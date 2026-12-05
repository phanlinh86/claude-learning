# Smidge's Castle Flip: game of the day, 2026-12-05

Rolled by `/build-game random` with the seed date 2026-12-05 (America/Los_Angeles).
First roll: merge-the-same-items board / toy room. Both were used in the last 14 days (merge 2026-11-25, toy room 2026-11-22), so:
- genre re-rolled with salts r1…r8 (r1–r7 all gave genres from the last 14 days) → **gravity-flip runner** (last used 2026-11-20);
- theme re-rolled with r1 (coral reef, used 2026-12-03) and r2 → **haunted-but-cute castle** (last used 2026-11-19).

Ingredients:
- genre: **gravity-flip runner**
- theme: **haunted-but-cute castle**
- hero: **a baby dragon**
- item: **fireflies**
- twist: **combo meter that grows the score multiplier**
- levels: **chapters of a storybook**

Nothing swapped: a baby dragon catching fireflies in a cosy, candle-lit castle at night fits together well, and the fireflies' glow is what makes the combo meter feel like a lantern filling up.

## Pitch
Smidge the baby dragon lives in Moonbeam Castle, and tonight the castle's fireflies have flown out of their lantern! Smidge's wings are still too small to fly, but his magic lets him flip which way is "down": tap and he swooshes up to run upside-down along the ceiling beams, tap again to drop back to the floor. Flip over open trapdoors and around pumpkin piles, book stacks, candle chandeliers and a sleepy bat, and catch the fireflies. Every firefly fills Smidge's **firefly lantern**: fill it to raise the score multiplier (×2 … ×6) and Smidge glows brighter, but the lantern slowly dims if you stop catching. Each part of the castle is a chapter of the storybook, from the golden evening Courtyard Hall to the Moonlit Tower.

## Core loop
- Each chapter is a long castle corridor that scrolls right to left; Smidge runs at a fixed spot on screen (auto-run, gently speeding up).
- Two running surfaces: the **floor** and the **ceiling beam**. Both have gaps (open trapdoors).
- Tap → gravity flips; Smidge arcs to the other surface (real acceleration, eased turn-over), lands with a soft "fwump" squash.
- Fireflies hover in little figure-eights, blinking, along both surfaces and across the flip path. Catching one scores and fills the lantern.
- Later chapters get darker; candle sconces light up, hazards get little warning lights, and Smidge's tiny nose flame glows ahead, so the next hazard is always visible in time.

## The twist: the firefly lantern (combo meter → multiplier)
- Every firefly caught adds one to the combo. Every 4 in a row the multiplier grows: ×1 → ×2 → … → ×6.
- The lantern has a timer: each catch refills it. If Smidge catches nothing for a few seconds (Easy 8 s, Normal 6 s, Hard 4.5 s), the lantern dims one step (the multiplier goes down by one) and the timer refills, so it fades gently, a step at a time.
- A bump or a fall breaks the combo (Normal/Hard reset to ×1, Easy halves it).
- The HUD shows the lantern filling up, its timer ring and the big ×N; Smidge glows brighter and the music adds a layer at each step.

## Controls
- One input: tap anywhere / click / Space / ↑ / ↓ / Enter flips gravity.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Firefly: +10 × multiplier. Each chapter finished: bonus 500 × chapter × round.
- 3 hearts (Easy 5). Bumping a prop or falling through a trapdoor (Boo the little ghost floats in and carries Smidge back) costs one heart and breaks the combo, with a short blink of safety. Each new chapter gives one heart back.
- No hearts → game over. Best score saved per difficulty.

## Levels: chapters of the storybook
1. **Chapter 1: The Courtyard Hall** (golden evening): lilac stone, banners, windows onto the castle garden, pink petals drifting. Slow, few trapdoors (easy for a 6-year-old).
2. **Chapter 2: The Portrait Gallery** (twilight): teal wood panels with framed landscape paintings, gentle rain on the windows.
3. **Chapter 3: The Spellbook Library** (dusk, moonrise): tall bookshelves, a mist outside, candle sconces light up, floating magic sparkles.
4. **Chapter 4: The Moonlit Tower** (night): deep indigo stone, round windows onto a big friendly moon and stars, Smidge's glow lights the way.
Each chapter is about 60–80 s and ends at the chapter door; a storybook page turns to the next chapter. After the Moonlit Tower the story starts again, a bit faster (endless).

## Customisation
Change Pictures screen: Smidge (hero), the firefly, and each chapter's background.

## Audience and platform
- Family-friendly: "haunted" means cute: a sleepy bat in a nightcap, Boo the friendly ghost, smiling pumpkins, warm candles; nothing scary. Bumps are soft "boing" bounces.
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
