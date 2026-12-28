# Yuki's Snow Globes · Mèo Yuki Tìm Đôi Quả Cầu Tuyết — requirement (2026-12-28)

Rolled with `/build-education-game random 4` (seed 2026-12-28, America/Los_Angeles): mechanic **memory cards: flip two cards to
find matching pairs (colour↔colour, number↔dots, letter↔picture)** (family *memory*), theme **arctic**, helper **a kitten**,
weather **sunny → breezy → rain → rainbow**, age 4 → colours · shapes · counting 1–5 · animals (homes).
Avoided families (last 3 games): build, container, music, path, pop, seek, trace. Recent games: Bibo's City Rocket, Kem's Candy
Hide & Seek, Bin's Jungle Blooms [memory], Kiko's Star Camp, Bubu's Teacup Boat, Lulu's Toy Box Puzzle.

**No swap.** The mix is coherent: a kitten in a knitted hat in the arctic summer (sunny → breezy → a soft rain shower → a rainbow
over the icebergs). The engine is forked from Bin's Jungle Blooms (`../turtle-jungle-blooms/`, the latest memory game).

The last memory games had cookie cards that flip (Kiki), clams on a hinge (Suri), flower buds that bloom (Bin). This one must feel
different, and the previous game was a drag-and-drop jigsaw, so the gesture is a **tap**, the reward a **snow-settling reveal**:
- the "cards" are **snow globes** standing on the snowy ledges of a big carved ice wall; every closed globe is full of
  **swirling snow** behind frosted glass — all globes look the same (no memory cue);
- tap a globe: it hops with a little squash, **the snow swirls down and settles** into a soft drift at the bottom of the dome, the
  frost clears from the top down with a sparkle and the picture shows inside the glass; Yuki the kitten points and names it;
- closing: the globe **gives a shake** (wobbles side to side on its base) and the snow whirls up again, frosting the glass — "shhk";
- **the deal**: every round the globes pop up out of the snow ledge one after another with a springy overshoot and a puff of powder;
- a found pair: both globes glow warm gold, the pictures bounce, **an ice crystal grows** beside each globe and **a glittering
  snowflake twirls up** from each into the sky;
- a mismatch: both globes shiver "brrr" and frost creeps back over the glass, then they shake shut;
- a finished wall: the globes do a happy sparkle wave, Yuki spins, a big friendly **snow goose** flies in with a knitted scarf rope,
  Yuki grabs it and is swung to the next ice wall;
- weather, one wall per chapter: **sunny** (bright sun, sparkles on the snow) → **breezy** (powder snow streaming off the ridges,
  racing clouds, Yuki's scarf flutters) → **rain** (a soft summer shower, drips from the icicles, splashes) → **rainbow** (a rainbow
  over the icebergs, sun glints).

## Pitch
Yuki the little kitten is visiting the snowy north! Snow globes stand on the ice wall and every globe hides a picture in its
swirling snow. Tap a globe and the snow settles — "A red mitten!" Find the other globe with the same picture: both glow and
snowflakes twirl up into the sky! Find every pair and a friendly snow goose swings Yuki to the next ice wall.

## Learning goals by age (4 chapters, easiest first)
| age | chapters (pairs) |
|---|---|
| 3 | colours · shapes · big & small (arctic friends) · arctic friends (two the same) |
| 4 (default) | colours · shapes · counting 1–5 (numeral ↔ that many dots) · arctic friends' homes (bear ↔ ice cave, penguin ↔ iceberg …) |
| 5 | shapes in mixed colours · counting 1–10 · capital letters (letter ↔ picture) · arctic friends' homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | first letter · adding within 20 · taking away within 10 · odd & even |

Arctic friends and homes: polar bear ↔ ice cave, penguin ↔ iceberg, whale ↔ sea, owl ↔ pine tree, fish ↔ frozen lake (ice hole),
bird ↔ nest. Colour things: mitten, woolly hat, sled, ball, boot, kite.

## Core loop
1. Yuki arrives at an ice wall; the globes pop up on the ledges. Their snow settles in a wave for a short **look** ("Look
   carefully!") and swirls up again.
2. The child taps a globe: the snow settles; Yuki leans, points and names the picture.
3. Second globe: same → both glow, ice crystals grow, snowflakes twirl up, a two-note chime, Yuki names the pair. Different → both
   shiver, Yuki kindly says what they were, they shake shut after a moment. An impatient third tap closes the two at once.
4. All pairs found → sparkle wave, Yuki's spin, the snow goose swings her to the next ice wall.
5. After 4 walls (or ≥ 3 and the chapter passed 75 s): **Talk time** — one question, 2–3 big picture choices + mic.
6. 4 chapters → celebration → Play again.

## Stars
3 per round with few mismatches (≤ max(1, pairs − 1)), 2 with ≤ 2 × pairs, 1 otherwise; +1 for a right Talk answer. Only up.

## Kindness rules
No fail state, no timer. 2 mismatches in a row → one unfound pair glows and peeks. Idle nudges after 12 s, backoff ×1.5 up to
30 s, hint cooldown 6 s. Tap Yuki or the bubble to hear the question again. Surprises (one round per chapter, never the warm-up): a
**baby seal** pops out of an ice hole (tap → it claps its flippers "arf arf!"), an **arctic hare** hops along the snow (tap → a big
hop), a **puffin** flutters by (tap → it loops).

## Voice lines (examples)
- EN: "Find two snow globes that match!", "A red mitten!", "Two red mittens — a pair!", "A ball and a kite. Let's look again!",
  "The polar bear lives in an ice cave!", "Look carefully!", "Now the snow swirls!", "Hooray, {child}! You found every pair!",
  "A sunny day in the snow!", "Whoosh! The wind is blowing the snow!", "Pitter-patter, here comes the rain!",
  "Look, a rainbow over the ice!", "Whee! The snow goose is taking us to the next ice wall!"
- VI: "Bé ơi, tìm hai quả cầu tuyết giống nhau nhé!", "Chiếc găng tay màu đỏ!", "Hai chiếc găng tay màu đỏ — một đôi!",
  "Gấu trắng sống trong hang băng!", "Bé nhìn kỹ nhé!", "Tuyết bay rồi!", "Giỏi quá, {child}! Bé tìm được hết rồi!",
  "Trời nắng đẹp trên xứ tuyết!", "Vù vù! Gió thổi tuyết bay!", "Tí tách, tí tách, mưa rồi!", "Nhìn kìa, cầu vồng trên băng!",
  "Vút! Ngỗng tuyết đưa mình sang bức tường băng mới nào!"

## Talk time (per chapter)
"What colour is this mitten?", "Which one is the circle?", "How many dots?", "Where does the polar bear live?" — 2–3 picture
choices for ages ≤ 5, optional mic.

## Parent settings
Hold the gear 2 s: age 3–7+, language EN/VI, child's name, sound, music, voice, microphone, volume. Language also on the title screen.

## Platform
iPhone / iPad Safari (portrait + landscape, safe areas, Add to Home Screen), any modern browser. GitHub Pages, no network after load,
no data leaves the device. All art original SVG, all sound synthesized.
