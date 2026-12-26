# Bubu's Teacup Boat · Thuyền Tách Trà Của Koala Bubu — requirement (2026-12-26)

Rolled with `/build-education-game random 4` (seed 2026-12-26, America/Los_Angeles): mechanic **maze ride: steer a little
car/boat with a finger along the road to the right answer** (family *path*), theme **bakery kitchen**, helper **a koala**,
weather **sunny → breezy → rain → rainbow**, age 4 → colours · shapes · counting 1–5 · animals (homes).
Recent families avoided: build, container, memory, music, pop, seek, trace (every family but *path* was used in the last 3
games). Recent games: Suri's Clam Pairs [memory], Mumu's Cloud Puzzle [build], Bibo's City Rocket [music+path+container],
Kem's Candy Hide & Seek [build+seek+pop], Bin's Jungle Blooms [memory+pop+container], Kiko's Star Camp [trace+music+seek+container].

No swap. Maze ride + bakery is close to Tupi's Bakery Delivery (2026-11-27, a cart on a biscuit road), so this game reads the
roll's "car/**boat**": Bubu steers a **teacup boat along a milk canal** carved into the bakery counter. The motion is new and
watery — the boat floats and bobs, leans into curves, leaves a wake of ripple rings, rides up little wave crests with a splash,
its biscuit paddle wheels spin and its straw-mast flag flutters — and the weather plays in the bakery's big window.
How it feels different from the last game (Kiko's Star Camp: tap/draw star to star on a felt banner): here the child **holds
and steers** a vehicle, the choice is made at the forks, the reward is a door knock, a friend's thank-you and the house's
windows lighting up with heart puffs from the cherry; a finished round → Bubu toots "Toot toot!" and shakes a sprinkle
fountain. Code base: `../fox-space-rover/` (Rin's Moon Rover, the newest maze-ride game), fully re-themed.

## Pitch
Bubu the baby koala baker delivers treats by boat. "Toot toot! A red cupcake is ready! Sail it to the RED cupcake house!"
The child holds Bubu's teacup boat and steers it along the milk river — at the fork, which way? — to the right cupcake house.
Knock knock: the door opens, a friend says thank you, the windows light up. Sunny morning, breezy day, rainy afternoon,
rainbow evening — all seen through the big bakery window.

## Learning goals by age (4 chapters, easiest first; one weather stage each)
| age | chapters |
|---|---|
| 3 | colours (2 houses) · shapes (2) · big & small · animals (take the cow to the cow's friend) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (strawberries counted aloud as they hop onto the saucer → house number N) · animal homes (3) |
| 5 | shapes with mixed colours (4) · counting 1–8 · capital letters · animal homes (4) |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## Core loop
1. **build** — milk pours from the big jug and fills the canal; cupcake houses pop up on their piers; the boat plops in.
2. **load** — a treat (cupcake, macaron, donut, jelly, lollipop — or an animal passenger, or N strawberries counted aloud) hops
   onto the boat's saucer. Bubu asks (voice + bubble).
3. **play** — the child drags the boat along the canal (a tap on a house or the canal also sails there — for the youngest).
   - right house → the boat slows and bobs, knock knock, the friend comes out, Bubu hands the treat over, windows light,
     heart puffs from the cherry; the boat sails back to the jug for the next treat.
   - wrong house → a soft bump on the pier, the friend peeks out and shakes its head kindly, Bubu names the house and repeats
     the goal, the boat reverses to the fork. Never a fail.
   - tap on the boat → its horn toots softly and Bubu repeats the question (a tap is not a drive).
4. **party** — "Toot toot!" Bubu shakes her sprinkle shaker: a sprinkle fountain; stars fly to the HUD.
5. **wipe** — a swirl of water sparkles; a new canal map appears.
6. After 4 rounds (or ≥ 3 once the chapter passed 75 s): **Talk time** — one question, 2–3 big picture choices + mic.
7. 4 chapters → celebration (all houses lit, confetti, sprinkles) → Play again.

## Stars
3 per round with no mistake, 2 with one, 1 otherwise; +1 for a right Talk-time answer. Assisted rounds ≤ 2★. Stars only go up.

## Kindness rules
No fail state, no timer pressure. After 2 mistakes the right canal shimmers and the ghost hand steers along it. Hint cooldown
6 s; idle nudges after 12 s, back off ×1.5 up to 30 s. The boat can never leave the canal. Surprises (one round per chapter,
never the warm-up): a tiny **hamster** peeks out of a tea tin, a **sparrow** sings on the window sill, in the rainbow evening
big **milk bubbles** float up (tap → pop). Never a mistake.

## Voice lines (examples)
- EN: "Toot toot! A red cupcake is ready! Sail it to the RED cupcake house!", "Take 3 strawberries to house number 3!",
  "Take the penguin home!", "A red cupcake for the red house! One more!", "This is the blue house. The cupcake is red!",
  "Hooray, all delivered! Great job, {child}!"
- VI: "Tu tu! Bánh cupcake màu đỏ xong rồi! Bé lái thuyền đến nhà bánh màu đỏ nhé!", "Bé chở 3 quả dâu tây đến nhà số 3 nhé!",
  "Đưa chim cánh cụt về nhà nào!", "Đây là nhà màu xanh dương. Bánh màu đỏ cơ!", "Giao hết rồi! Giỏi quá!"

## Talk time (one per chapter)
colours "What colour is this?" (paint blobs) · shapes "Which one is the {shape}?" · count "How many strawberries?" (numerals
with dots) · animals "Where does the {animal} live?" (home badges; age 3 "Who is this?"). Picture choices for ages ≤ 5.

## Parent settings (hold the gear 2 s)
Age 3–7+, language EN / VI (also on the title), child's name, sound, music, voice, microphone, volume (default 100 %).

## Platform
iPhone and iPad Safari (portrait and landscape, safe areas, Add to Home Screen) and any desktop browser. GitHub Pages,
no network after load, no data leaves the device, original art and synthesized sound only.
