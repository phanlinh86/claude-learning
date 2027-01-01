# Nimbi's Toybox Tunes — game of the day, 2027-01-01

Rolled by `/build-game random` (seed: the date in America/Los_Angeles, 2027-01-01). Forked from `frog-jungle-match` (the last memory-match game, 2026-12-16): the board/flip engine is reused; the hero, art, twist, HUD, sound and scenery are new.

| Table | Rolled | Note |
|---|---|---|
| genre | memory-match cards with a timer | re-rolled to `r2`: balloon / bubble popper (12-21) and gravity-flip runner (`r1`, 12-20) were used in the last 14 days; memory-match was last used on 2026-12-16 (16 days ago) |
| theme | toy room | re-rolled to `r3`: outer space (12-29), city rooftops at night (`r1`, 12-30) and farmyard (`r2`, 12-27) were used in the last 14 days; toy room was last used on 2026-12-13 |
| hero | a cloud sprite | |
| item | musical notes | |
| twist | gentle gravity changes per level | |
| levels | depth zones | down into a giant toy chest: Top Shelf → Block Bin → Plushie Pile → Treasure Bottom |

Nothing swapped: a puffy cloud sprite bouncing around a toy chest looking for twin musical notes fits, and gravity shows off nicely in falling cards, bouncing hops and flying notes.

## Pitch
The music box's notes got all mixed up in the toy chest! Nimbi, a little puffy cloud sprite, bounces across toy cards to find the twin musical notes, and every pair flies in a real arc into Tinka, the wind-up music box, who plays it as the next note of the zone's song. The deeper you go into the chest, the stranger the gravity gets: floaty in the Block Bin, heavy in the Plushie Pile and moon-floaty at the starry Treasure Bottom. The cards fall onto the board, Nimbi bounces and the notes fly — all following the zone's gravity.

## Core loop
The cards drop onto the board (they fall with the zone's gravity and bounce to rest) and show their notes for a quick peek ("Remember the notes!"), then turn face down. Tap a card, then another. Same note: a match — Nimbi bounces there, the notes fly into Tinka and time is added. Different notes: they wiggle and turn back. Clear the board to go deeper into the chest.

## Controls
- **Touch / mouse:** tap or click a card.
- **Keyboard:** arrow keys / WASD move the highlight, Space or Enter flips; Esc/P pause; M sound; F11 full screen.

## Score and lose
- A match is worth 10 points.
- **Chord bonus:** a match made while the last pair's notes are still flying scores +5 ("Chord!"). In floaty zones the notes stay in the air longer, so chords are easier.
- A wrong pair costs nothing if neither card had been seen before. If one had been seen, it costs a few seconds (Easy 0.5 s, Normal 2 s, Hard 3 s — Easy lowered after the playtest so struggling 4-year-olds can still finish) and the zone is no longer perfect.
- Clearing the board gives points per second left (Easy 1, Normal 3, Hard 5 — per difficulty after the playtest, so the time bonus doesn't dwarf the matches), and +50 for a perfect zone.
- The wind-up key runs down (timer at 0): Nimbi and Tinka fall asleep → game over.

## The twist: gentle gravity changes per zone
Top Shelf 1× (normal) → Block Bin 0.7× (floaty) → Plushie Pile 1.3× (heavy) → Treasure Bottom 0.5× (moon-floaty). Gravity drives: the cards' fall and bounce when dealt, Nimbi's bouncing hops (longer, higher arcs when floaty; quick, low ones when heavy), the notes' flight to Tinka, a matched card's tumble off the board, and the falling ambient bits (dust, little blocks, feathers, stars). A gravity gauge in the HUD and a "Floaty!" / "Heavy!" sign at each zone make it readable.

## Levels
Top Shelf 4×3 (6 pairs), Block Bin 4×4 (8), Plushie Pile 5×4 (10), Treasure Bottom 6×4 (12), then the chest starts again a bit faster. Each zone has its own backdrop and ambient animation (sunbeam dust, tumbling toy blocks, drifting feathers and fluff, rising glow-stars), plus spinning toy pinwheels and a toy train track along the bottom.

## Customisation
The player can swap Nimbi, one note (their picture becomes a pair on every board) and the background for their own pictures.

## Audience and platform
Family-friendly, first zone easy for a 4–6-year-old, nothing scary. Browser (iPhone, iPad, desktop) + portable Windows exe.
