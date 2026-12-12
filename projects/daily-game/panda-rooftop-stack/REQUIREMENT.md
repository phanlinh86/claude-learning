# Tofu's Cupcake Skyline: game of the day, 2026-12-12

Rolled by `/build-game random` with the seed date 2026-12-12 (America/Los_Angeles).
Ingredients:
- genre: ~~memory-match cards with a timer~~ (used 2026-11-30) → ~~tiny platform hopper~~ (r1, used 12-08) → **drop-and-stack physics tower** (salt `r2`, last used 11-19)
- theme: ~~cloud kingdom~~ (used 11-30) → jungle (r1, 12-01) → coral reef (r2, 12-03) → cozy kitchen (r3, 11-29) → cloud kingdom (r4) → volcano island (r5, 12-02) → jungle (r6) → cozy kitchen (r7) → **city rooftops at night** (salt `r8`, last used 11-26)
- hero: **a panda**
- item: **cupcakes**
- twist: **a magnet power-up**
- levels: **planets**
Nothing was swapped. The planets fit the night rooftops: Tofu stacks a tower so tall that the planet in the sky sends a little friend down to fetch the cupcakes.

## Pitch
Tofu the panda baker floats over the city rooftops at night in her little striped hot-air balloon, a bakery box dangling from a hook. Little Zib, a friendly alien who lives on the planets, is hungry for cupcakes, so Tofu stacks bakery boxes into a tower tall enough to reach his saucer. Tap to drop a box. Land it in the middle and the tower grows straight; too far over the edge and it tumbles. Cupcakes float in the air, and a falling box that passes through them catches them. Grab the floating **magnet** and the next three boxes turn magnetic: they curve gently toward the middle of the tower as they fall, and pull nearby cupcakes in.

## Core loop
- Tofu's balloon swings smoothly left and right above the tower (pendulum-like ease at the edges), the box hanging under it.
- Tap / click / Space drops the box. It falls with gravity, keeping a little of the balloon's sideways speed.
- Close to the centre = **Perfect!** (snaps to centre, combo, hangs a little glowing fairy-light bulb on that box). Partly over = it stays, off-centre. Its centre past the edge = it tips over and tumbles away (lose a heart).
- Real stacking physics: centre-of-mass topples, damped spring sway after each landing.
- Floating cupcakes bob in the air between the balloon and the tower; a falling box that passes through one catches it.
- The camera rises with the tower.

## Controls
- One input: tap anywhere / click / Space / Enter / ↓ drops the box.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Each box that stays: +10. Perfect: +10 × combo (cap ×5).
- Cupcakes: +5 each (+10 while a magnet is active, "magnet cupcakes").
- Every 5 cupcakes Tofu bakes a birthday cake: +1 heart (up to the max).
- 3 hearts (Easy 5). A box that falls off, or a toppled part of the tower, costs a heart. No hearts → game over.
- Best score saved per difficulty.

## Twist: the magnet power-up
- Every few boxes a horseshoe magnet floats in the cupcake band. A falling box that passes through it catches it: **Magnet ×3!**
- While the magnet has charges, Tofu's hook glows, and every dropped box is magnetic: a soft spring force pulls it sideways toward the tower top's centre while it falls (a visible curved path, so a near miss can become a Perfect), and cupcakes within reach fly toward the box (inherited velocity, curving in) and are caught.
- Each drop uses one charge; a ring of three dots in the HUD shows what's left. On Easy the magnet appears more often.

## Levels: planets
1. **The Moon: Maple Street** — cosy brick rooftops, chimneys, a water tower, a big smiling full moon. Fireflies and shooting stars. Goal: 10 boxes.
2. **Mars: Market Square** — warm rose-red sky with the red planet rising, terracotta roofs, striped awnings, a glowing bakery sign (no text). Sky lanterns drift up. Goal: 12 boxes.
3. **Saturn: Skyline Park** — violet sky with a ringed planet, tall buildings with lit windows, a rooftop garden. Candy sprinkles tumble down (it's a bakery town). Goal: 13 boxes.
4. **Neptune: Harbour Lights** — deep teal sky with the blue planet, harbour cranes, a lighthouse, soft snow drifting at different depths. Goal: 15 boxes.
Reaching the goal: Zib flies down in his little saucer, waves, and takes the cupcakes; then the next planet starts with a fresh tower on a new rooftop. After Neptune the trip starts again (endless), a bit faster each loop.

## Customisation
Change Pictures screen: Tofu (hero), the box, the cupcake, and each planet's background.

## Audience and platform
- Family-friendly: nothing scary, friendly alien, night is cosy and never black. The first level must be easy for a 6-year-old.
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
