# Bloop's Reef Reel: game of the day, 2026-12-03

Rolled by `/build-game random` with the seed date 2026-12-03 (America/Los_Angeles).
Ingredients:
- genre: ~~rhythm tap on the beat~~ → **fishing with a timing reel** (salt `r7`; rhythm tap was used on 2026-12-01 and salts r1–r6 all landed on genres used in the last 14 days; fishing was last used on 2026-11-18)
- theme: ~~arctic~~ → **coral reef** (salt `r2`; arctic was used on 2026-11-20 and r1 outer space on 2026-11-21; coral reef was last used on 2026-11-17)
- hero: **a submarine**
- item: ~~acorns~~ → **seashells** (swapped: acorns don't belong under the sea; seashells are the reef's own treasure and keep the four-colours-by-depth fishing rule)
- twist: **a friendly helper that appears at combo 5**
- levels: **floors of a building** (the four floors of the Reef Tower, a coral-covered tower on the sea bed)

## Pitch
Bloop the little yellow submarine is climbing the **Reef Tower**, a tall coral tower full of fishy neighbours. On every floor Bloop parks on a coral balcony and lowers a **claw on a line** through a hatch into the floor's shell garden, where pretty **seashells** float by inside air bubbles. Hold to let the claw sink, let go to let it float up, and touch a shell to grab it. Then reel it in with well-timed taps! Grumpy **pufferfish** drift by too: bump one and *pfff*, the line snaps. Reel **5 good taps in a row** and **Inky the baby octopus** swims over to help: a wider green zone, puffers shooed away, and +10 for every shell while Inky stays. A rare **golden shell** is worth 5 pink ones.

## Core loop
- Side view. Bloop hovers on a balcony in the middle of the screen; the line runs from Bloop's crane arm down through a hatch in the balcony.
- Shells in bubbles, decorative little fish and pufferfish swim across at different depths. A gentle water current sways the line.
- **Roam:** hold to sink the claw, let go and it floats up. Touch a shell to grab it.
- **Reel:** a reel meter with a swinging needle and a green zone. Tap in the green: the shell comes up a step (Perfect gold centre: two steps). Tap outside: it slips down; three slips and it floats free. At the top Bloop drops it in the shell basket.
- **Combo + Inky (the twist):** every good or Perfect tap adds 1 to the combo; a slip, an escape or a snap resets it. At combo 5 Inky arrives (announced with a "Inky is here!" word and a happy jingle) and stays for 20 s or until the combo breaks. While Inky helps: reel green zone ×1.5, pufferfish near the line turn away, +10 bonus for each shell caught. Then Inky waves bye and comes back the next time the combo reaches 5.
- Pufferfish: touching one while roaming snaps the line (lose one of three lines). They ignore the claw while you reel.

## Controls (one input)
- Keyboard: hold **Space** / **↓** / **S** to sink; press to tap the reel. Mouse/touch: hold anywhere to sink; tap anywhere to reel.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Pink scallop (shallow) 10, mint snail shell (middle) 20, purple spiral shell (deep) 30, **golden shell 50 (= 5 pink)**. +5 for each Perfect tap. +10 per shell while Inky helps.
- Three lines (spools). A pufferfish bump snaps one; no lines left → game over. Clearing a floor gives a line back (max 3).
- Best score saved per difficulty.

## Levels: floors of the Reef Tower (distinct backgrounds and ambient animation)
Each floor needs 8 shells (Hard 10).
1. **Sandy Cellar**: warm sand walls, barrels and anchor, sleepy crab, sand motes drifting; dim lantern light.
2. **Kelp Lobby**: green kelp curtains swaying, a shell reception desk, fish residents peeking from round windows; plankton sparkles.
3. **Bubble Library**: purple-blue coral shelves of shell "books", glowing bubble lamps bobbing.
4. **Sunlit Rooftop**: the top of the tower, the bright sea surface shimmering above, sun rays and swaying light, schools of tiny fish.
After the rooftop the tower keeps going (endless, a bit faster).

## Customisation
Change Pictures: replace Bloop (hero), the shell, the pufferfish, and each floor's background.

## Audience and platform
- Family-friendly: nothing scary, nothing gets hurt. Pufferfish are grumpy-cute; a snapped line goes "boing" with a bubble pop.
- Level 1 must be easy for a 6-year-old: wide green zone, slow needle, few pufferfish, none in the first 10 s.
- Browser (GitHub Pages, iPhone / iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
