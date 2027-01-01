# Toto's Barn Doors · Voi Toto Tìm Đôi Cửa Nhà Kho — requirement (2027-01-01)

Rolled with `/build-education-game random 4` (seed 2027-01-01, America/Los_Angeles): mechanic **memory cards: flip two cards to
find matching pairs (colour↔colour, number↔dots, letter↔picture)** (family *memory*), theme **outer space**, helper **a baby
elephant**, weather **sunny → breezy → rain → rainbow**, age 4 → colours · shapes · counting 1–5 · animals (homes).
Avoided families (last 3 games): build, container, music, path, pop, seek, trace. Recent games: Bubu's Teacup Boat, Lulu's Toy Box
Puzzle, Yuki's Snow Globes [memory], Coco's Oasis Dots, Kai's Pirate Island Hide & Seek, Tibu's Lotus Pond Puzzle.

**One swap: theme outer space → sunny farm.** Memory + outer space + a baby elephant is exactly Popo's Star Pods (2026-12-10), and
rain/rainbow weather does not fit space. A farm fits the weather perfectly (sunny fields → a breezy day with straw flying → a
summer shower → a rainbow over the hills) and no memory game has been on a farm. The engine is forked from Yuki's Snow Globes
(`../kitten-arctic-globes/`, same weather set).

The last game was a drag-and-drop jigsaw, so the gesture is a **tap**; the reveal must differ from the globes (snow settling), clams
(hinge) and flowers (bloom):
- the "cards" are little **barn hatches** — square hay-loft windows with **two wooden swing doors** (red-barn trim, a white X-brace,
  a tiny brass latch) — standing in rows on the window sills of a big red **barn wall**; all closed hatches look identical;
- tap a hatch: it hops with a squash, the latch clicks, **both doors swing open** outwards (one left, one right, with a springy
  overshoot and a creak) and the picture is shown in a cosy hay-lined nook with warm lamp light; Toto points and names it;
- closing: the doors **swing shut** with a wooden "clack" and the hatch gives a little wobble;
- **the deal**: every round the hatches pop up out of the hay on the sills one after another with a springy overshoot and a puff of
  straw;
- a found pair: both hatches glow warm gold, the pictures bounce, **a sunflower grows** beside each and **a butterfly flutters up**
  from each into the sky (wings in the pair colour);
- a mismatch: the doors droop half-shut and shiver, Toto kindly names both, then they swing shut;
- a finished barn: the hatches clap their doors in a wave, Toto trumpets "Pa-oo!" with his trunk up, a friendly **stork** flies in
  with a striped rope swing, Toto grabs it with his trunk and is swung to the next barn;
- weather, one barn per chapter: **sunny** → **breezy** (straw and leaves blowing, racing clouds, the windmill spins, Toto's
  neckerchief flutters) → **rain** (a summer shower, drips from the barn eaves, splashes and puddles) → **rainbow** over the hills.

## Pitch
Toto the baby elephant is helping on the farm! Little barn doors hide pictures — tap a door and it swings open: "A red tractor!"
Find the other door with the same picture: both glow, sunflowers grow and butterflies fly up! Find every pair and a friendly stork
swings Toto to the next barn.

## Learning goals by age (4 chapters, easiest first)
| age | chapters (pairs) |
|---|---|
| 3 | colours · shapes · big & small (farm animals) · farm animals (two the same) |
| 4 (default) | colours · shapes · counting 1–5 (numeral ↔ that many dots) · farm animals' homes (cow ↔ barn, hen ↔ coop …) |
| 5 | shapes in mixed colours · counting 1–10 · capital letters (letter ↔ picture) · farm animals' homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | first letter · adding within 20 · taking away within 10 · odd & even |

Farm animals and homes: cow ↔ barn (cow shed), pig ↔ mud puddle, hen ↔ hen house, duck ↔ pond, dog ↔ kennel, rabbit ↔ hutch.
Colour things: tractor, bucket, boot, ball, kite, watering can.

## Core loop
1. Toto arrives at a barn; the hatches pop up on the sills. They open in a wave for a short **look** ("Look carefully!") and close.
2. The child taps a hatch: the doors swing open; Toto leans, points and names the picture.
3. Second hatch: same → both glow, sunflowers grow, butterflies fly up, a two-note chime, Toto names the pair. Different → both
   droop and shiver, Toto kindly says what they were, they swing shut after a moment. An impatient third tap closes the two at once.
4. All pairs found → door-clap wave, Toto's trumpet, the stork swings him to the next barn.
5. After 4 barns (or ≥ 3 and the chapter passed 75 s): **Talk time** — one question, 2–3 big picture choices + mic.
6. 4 chapters → celebration → Play again.

## Stars
3 per round with few mismatches (≤ max(1, pairs − 1)), 2 with ≤ 2 × pairs, 1 otherwise; +1 for a right Talk answer. Only up.

## Kindness rules
No fail state, no timer. 2 mismatches in a row → one unfound pair glows and peeks. Idle nudges after 12 s, backoff ×1.5 up to
30 s, hint cooldown 6 s. Tap Toto or the bubble to hear the question again. Surprises (one round per chapter, never the warm-up): a
**piglet** pops out of a hay pile (tap → it hops "oink oink!"), a **lamb** hops along the grass (tap → a big boing "baa!"), a
**ladybird** flies by (tap → it loops).

## Voice lines (examples)
- EN: "Find two doors that match!", "A red tractor!", "Two red tractors — a pair!", "A ball and a kite. Let's look again!",
  "The cow lives in the barn!", "Look carefully!", "Now the doors close!", "Hooray, {child}! You found every pair!",
  "A sunny day on the farm!", "Whoosh! The wind is blowing the straw!", "Pitter-patter, here comes the rain!",
  "Look, a rainbow over the farm!", "Whee! The stork is taking us to the next barn!"
- VI: "Bé ơi, tìm hai cánh cửa giống nhau nhé!", "Chiếc máy cày màu đỏ!", "Hai chiếc máy cày màu đỏ — một đôi!",
  "Bò sống trong chuồng bò!", "Bé nhìn kỹ nhé!", "Cửa đóng lại rồi!", "Giỏi quá, {child}! Bé tìm được hết rồi!",
  "Trời nắng đẹp ở nông trại!", "Vù vù! Gió thổi rơm bay!", "Tí tách, tí tách, mưa rồi!", "Nhìn kìa, cầu vồng trên nông trại!",
  "Vút! Cò đưa mình sang nhà kho mới nào!"

## Talk time (per chapter)
"What colour is this tractor?", "Which one is the circle?", "How many dots?", "Where does the cow live?" — 2–3 picture choices for
ages ≤ 5, optional mic.

## Parent settings
Hold the gear 2 s: age 3–7+, language EN/VI, child's name, sound, music, voice, microphone, volume. Language also on the title screen.

## Platform
iPhone / iPad Safari (portrait + landscape, safe areas, Add to Home Screen), any modern browser. GitHub Pages, no network after load,
no data leaves the device. All art original SVG, all sound synthesized.
