# Zuzu's Treehouse Beat: game of the day, 2026-12-01

Rolled by `/build-game random` with the seed date 2026-12-01 (America/Los_Angeles).
Ingredients (no re-rolls needed: rhythm tap was last used on 2026-11-16 and jungle on 2026-11-11, both outside the 14-day window):
- genre: **rhythm tap on the beat**
- theme: **jungle**
- hero: **a bee**
- item: **coins**
- twist: **gentle gravity changes per level**
- levels: **floors of a building** → the four floors of a jungle treehouse

Nothing was swapped. Rhythm tap + floors of a building also appeared in Momo's Dino Drums (2026-11-16), so this game deliberately plays differently: coins are **tossed in real gravity arcs** onto **three leaf drums**, instead of hopping along two rails, and there is no helper. The code scaffold is forked from Momo's Dino Drums (audio clock, judging, mobile layer, wrapper, tests).

## Pitch
Deep in the jungle stands a tall treehouse where the animals hold a music party every evening. Bongo the monkey sits on his branch and tosses shiny coins to the beat of the jungle band. The coins fly in big arcs and land on three leaf drums. Zuzu the bee zips to the right drum and taps it just as the coin lands: "boom!" The coin bounces up into Zuzu's honey jar. Every floor of the treehouse has its own gravity: on the Vine Lounge coins float slowly like soap bubbles, on the Rain Deck they drop fast and low. Watch the arc, feel the beat, tap!

## Core loop
- Side view of one treehouse floor. Bongo sits on a branch on the left. Three leaf drums (left, middle, right) stand on the deck.
- Bongo tosses a coin **on a beat**; it flies in a gravity arc and lands on a drum **exactly on a later beat** (flight time is a whole number of beats on each floor).
- A ring on the target drum shrinks as the coin comes down, so even non-readers can see when to tap.
- Tap that drum when the coin lands: Perfect / Good / Miss. Zuzu zips over and drums; each catch plays a melody note on top of the band.
- A miss: the coin bonks off the drum's rim, bounces on the deck and rolls away ("oops").
- The **buzz meter** (Zuzu's honey jar) fills with catches and drains with misses. Empty → Zuzu needs a nap → game over.
- **Combo**: every 10 catches in a row raise the multiplier (×2, ×3, ×4). A miss resets it.
- Each floor is one song (about a minute). Clear the song → Zuzu rides the vine lift up to the next floor.

## Controls
- **Left / middle / right drum:** ← ↓ → , A S D, or J K L. Tap the drum's column on a touch screen or click it with a mouse.
- **Easy:** one-button play: any key or any tap catches the next coin.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Perfect = 100 × multiplier, Good = 50 × multiplier. A rare **sun coin** is worth ×3.
- Buzz meter empty → game over. Song cleared → bonus = buzz % × 10. Best score saved per difficulty.

## The twist: gentle gravity changes per floor
Each floor has its own gravity, announced by a banner and a little HUD badge (feather = floaty, leaf = normal, pebble = heavy):
1. **Root Hollow** (ground floor, morning among giant roots): normal gravity, coins fly for 2 beats. 84 BPM.
2. **Vine Lounge** (hammocks and hanging vines, butterflies): **floaty**, lazy high arcs that take 3 beats. 92 BPM.
3. **Rain Deck** (a warm rain shower on the canopy deck): **heavy**, quick low arcs. 100 BPM.
4. **Moon Lookout** (top deck at night, fireflies, a big moon): **very floaty**, slow moon arcs. 104 BPM.
After the Moon Lookout the day starts again, a little faster (endless).
Physics is real: one gravity value per floor drives the toss arc, the miss bounce and the falling raindrops.

## Customisation
Change Pictures screen: replace Zuzu (hero), the coin, Bongo (the tosser), and each floor's wall picture.

## Audience and platform
- Family-friendly: nothing scary, nothing hurts. Missing is "oops", game over is "Zuzu needs a nap".
- Easy: one-button play, wide timing window, slow-draining buzz meter, first floor can't be lost. Floor 1 on Normal is easy for a 6-year-old.
- Browser (GitHub Pages, iPhone / iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
