# Pim's Leaf Factory: game of the day, 2026-12-17

Rolled by `/build-game random` with the seed date 2026-12-17 (America/Los_Angeles).

Base roll: tiny platform hopper · candy land · a bee · leaves · the hero slowly grows bigger · times of day.
Re-rolls (no genre or theme from the last 14 days, 2026-12-03 … 2026-12-16):
- genre: tiny platform hopper (2026-12-08) → r1 bubble popper (12-06) → r2 one-button flyer (12-15) → r3 catcher (12-04) → r4 brick-breaker (12-11) → r5/r6 bubble popper → r7 flyer → r8/r9 fishing (12-03) → r10 gravity-flip (12-05) → **r11 rhythm tap on the beat** (last used 2026-12-01, outside the window).
- theme: candy land (2026-12-09) → r1 desert oasis (12-14) → **r2 friendly robots factory** (last used 2026-11-28).

Final ingredients:
- genre: **rhythm tap on the beat**
- theme: **friendly robots factory**
- hero: **a penguin** (swapped from *a bee*: a bee drumming in a rhythm game was exactly Zuzu's Treehouse Beat on 2026-12-01)
- item: **leaves** (shiny tin leaves the factory makes for the giant Robot Tree)
- twist: **the hero slowly grows bigger**
- levels: **times of day** → four work shifts: Dawn, Noon, Sunset, Night

The code scaffold (audio clock, judging, chart generator, mobile layer, Windows wrapper, tests) is forked from Zuzu's Treehouse Beat, but the game plays differently: leaves **flutter down from a machine at the top** in a swaying pendulum fall that ticks with the beat, Pim **grows bigger** as he keeps the beat (and shrinks back one size on a miss), and the levels are **shifts of the day** with their own light, breeze and music.

## Pitch
In a cheerful robot factory, Bolt the leaf-press robot stamps out shiny tin leaves for the giant Robot Tree. Every leaf pops out of Bolt's chute on the beat, then sways side to side like a real leaf — tick … tock — and lands on one of three springy drum pads exactly on a later beat. Pim the little penguin bonks the pad just as it lands: *boing!* The leaf springs up and zooms into the factory's spark meter. Keep the beat and Pim grows bigger and bigger, with a deeper, happier *BOOM*. From the pink Dawn Shift to the glowing Night Shift, keep the factory humming!

## Core loop
- Side view of the factory floor. Bolt's leaf press hangs from a beam at the top centre. Three drum pads (left, middle, right) stand on the floor.
- Bolt puffs a leaf out **on a beat**; it falls under gravity with air drag (it reaches a gentle terminal speed) and swings left-right like a pendulum, crossing its centre line **on every beat**, and lands on its pad **exactly on a later beat**.
- A ring on the target pad shrinks as the leaf comes down, so non-readers see when to tap.
- Tap that pad when the leaf lands: Perfect / Good / Miss. Pim waddles over (heavier when bigger) and bonks it; every catch plays a melody note on top of the factory band.
- A miss: the leaf skids off the pad's rim and flutters down to the floor ("oops").
- The **spark meter** (a friendly battery) fills with catches and drains with misses. Empty → the factory takes a nap → game over.
- Each shift is one song (about a minute). Clear it → the factory clock spins to the next shift.

## The twist: Pim slowly grows bigger
- Every few catches in a row Pim grows one size (10 in the first draft; tuned by the playtest to 4 on Easy, 8 on Normal, 10 on Hard so small kids really see it) (4 sizes: small → medium → big → BIG), shown with a "Pim grew!" pop and a size badge. Size = score multiplier ×1…×4.
- Bigger Pim is heavier: he glides between pads a bit slower (lower spring frequency, real mass), his bonk is deeper and squashes the pad more, and his belly makes the catch window a little wider (+8 ms per size).
- A miss makes Pim shrink back **one** size (not all the way), so small kids keep their progress. On Easy only the second miss in a row shrinks him.

## Levels (times of day)
1. **Dawn Shift** — pink sunrise in the big windows, robots yawning awake, dust motes in sun beams. 84 BPM, leaves fall 3 beats, calm sway.
2. **Noon Shift** — bright blue sky, busy steam puffs from the pipes. 92 BPM, 3 beats.
3. **Sunset Shift** — golden light, a fan breeze makes the leaves swing wider. 100 BPM, 4 beats.
4. **Night Shift** — dark blue, stars in the windows, lamps glow and the leaves glow so they stay easy to see. 104 BPM, 4 beats.
After the Night Shift a new day starts, a little faster (endless).

## Controls
- Left / middle / right pad: ← ↓ →, A S D, or J K L. Tap the pad's column on a touch screen or click it.
- **Easy:** one-button play: any key or any tap catches the next leaf.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Perfect = 100 × size, Good = 50 × size. A rare **golden leaf** is worth ×3.
- Spark meter empty → game over. Shift cleared → bonus = spark % × 10. Best score saved per difficulty.

## Customisation
Change Pictures screen: replace Pim (hero), the leaf, Bolt (the press robot) and each shift's wall picture.

## Audience and platform
- Family-friendly: nothing scary, nothing hurts. Missing is "oops", game over is "the factory takes a nap".
- Easy: one-button, wide timing window, first shift can't be lost. Dawn Shift on Normal is easy for a 6-year-old.
- Browser (GitHub Pages, iPhone / iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
