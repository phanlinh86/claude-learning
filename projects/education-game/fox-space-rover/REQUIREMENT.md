# Rin's Moon Rover · Cáo Rin Lái Xe Vũ Trụ — requirement (2026-12-16)

Rolled with `/build-education-game random 4` (seed 2026-12-16, America/Los_Angeles): mechanic **maze ride: steer a little
car/boat with a finger along the road to the right answer** (family *path*), theme **outer space**, helper **a baby fox**,
weather **spring → summer → autumn → winter**, age 4 → colours · shapes · counting 1–5 · animals (homes).
Recent families avoided: build, container, memory, music, pop, seek, trace. Recent games: Popo's Star Pods [memory+path+pop],
Bibi's Rain Trails [trace], Miu's Kitchen Band [music], Momo's Farm Tower [build], Kiki's Candy Cards [memory],
Bon's Treasure Trails [trace].

No swap. Space + four seasons is read as **four little planets** (Blossom, Sunny, Leafy and Snowy Planet) — the same reading
Popo's Star Pods used, but here the camera is on the **ground**: a top-down moon-base map, not a station of floating pods.

How it feels different from the last games: the last game (Bon's Treasure Trails) was **trace a route with the finger** and the
helper flew above the finger. Here the child **holds the rover and drives it** — the rover is stuck to the road (it can never
leave it), so the choice is made at the forks. The motion is **low-gravity**: the rover floats up over crater bumps and lands
softly, moon dust hangs in the air, its antenna ball wobbles on a spring, the delivered parcel floats over to the dome in a
long slow arc. The reward is new: the dome's airlock slides open, a friend floats out and waves, the dome lights up and its
antenna puffs little hearts; all parcels delivered → Rin howls "Awoo!" and waves a sparkler wand that throws a floaty sparkle
fountain. The code base is Tupi's Bakery Delivery (the only earlier maze-ride game, 2026-11-27), fully re-themed.

## Pitch
Rin the baby fox astronaut runs the delivery rover on a little planet. "Beep! A red moon gem is ready! Drive it to the RED
dome!" The child holds Rin's moon rover and drives it along the glowing moon road — at the fork, which way? — to the right
dome. Whoosh: the airlock opens, a friend floats out and says thank you, the dome lights up. Blossom Planet in spring, Sunny
Planet in summer, Leafy Planet in autumn, Snowy Planet in winter.

## Learning goals by age (4 chapters, easiest first; one planet/season each)
| age | chapters |
|---|---|
| 3 | colours (2 domes) · shapes (2) · big & small · animals (take the cow to the cow's friend) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (stars counted aloud as they hop into the rover → dome with that number) · animal homes (3) |
| 5 | shapes with mixed colours (4) · counting 1–8 · capital letters · animal homes (4) |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## Core loop
1. **build** — the moon road lights up from Rin's rocket base, lamp by lamp; domes pop up along it; the rover rolls out.
2. **load** — the base's hatch pops and the parcel (a moon gem, planet ball, toy rocket, star lantern, balloon — or a passenger,
   or N stars counted aloud) floats into the rover's cargo tray. Rin asks (voice + bubble).
3. **play** — the child drags the rover along the road (a tap on a dome or the road also drives there — for the youngest).
   - right dome → brake, the airlock opens, the friend floats out, Rin hands the parcel over, the dome lights, heart puffs from
     its antenna; the rover drives back to base for the next parcel.
   - wrong dome → a soft bump, the friend peeks out and shakes its head kindly, Rin names the dome and repeats the goal, the
     rover reverses to the fork. Never a fail.
   - tap on the rover → it beeps, Rin yips and repeats the question (a tap is not a drive).
4. **party** — Rin howls "Awoo!" and waves her sparkler wand: a floaty sparkle fountain; stars fly to the HUD.
5. **wipe** — a swirl of seasonal particles and stardust sweeps across; a new moon-base map appears.
6. After 4 rounds (or ≥ 3 once the chapter passed 75 s): **Talk time** — one question, 2–3 big picture choices + mic.
7. 4 planets → celebration (all domes lit, confetti, Rin's sparkles) → Play again.

Rounds per chapter (domes × parcels): warm-up 2 × 1, then 3 × 2 at age 4.

## Stars
3 per round with no mistake, 2 with one, 1 otherwise; +1 for a right Talk-time answer. Assisted rounds ≤ 2★. Stars only go up.

## Kindness rules
No fail state, no timer pressure. After 2 mistakes the right road glows and the ghost hand drags along it. Hint cooldown 6 s;
idle nudges after 12 s, back off ×1.5 up to 30 s. The rover can never leave the road. Surprises (one round per chapter, never
the warm-up): a tiny **robot** peeks out of a crater (tap → it beeps and waves), a smiling **shooting star** rests in the sky
(tap → it sings a twinkle and loops), on Snowy Planet big **snowflakes** (tap → they twinkle). Never a mistake.

## Voice lines (examples)
- EN: "Beep! A red moon gem is ready! Drive it to the RED dome!", "Take 3 stars to dome number 3!", "Take the penguin home!",
  "A red moon gem for the red dome! One more!", "This is the blue dome. The gem is red!", "Beep beep! Awoo!",
  "Hooray, all delivered! Great job, {child}!"
- VI: "Bíp! Viên đá mặt trăng màu đỏ xong rồi! Bé lái xe đến mái vòm màu đỏ nhé!", "Bé chở 3 ngôi sao đến mái vòm số 3 nhé!",
  "Đưa chim cánh cụt về nhà nào!", "Đây là mái vòm màu xanh dương. Viên đá màu đỏ cơ!", "Bíp bíp!", "Giao hết rồi! Giỏi quá!"

## Talk time (one per chapter)
colours "What colour is this?" (paint blobs) · shapes "Which one is the {shape}?" · count "How many stars?" (numerals with
dots) · animals "Where does the {animal} live?" (home badges; age 3 "Who is this?"). Picture choices for ages ≤ 5.

## Parent settings (hold the gear 2 s)
Age 3–7+, language EN / VI (also on the title), child's name, sound, music, voice, microphone, volume (default 100 %).

## Platform
iPhone and iPad Safari (portrait and landscape, safe areas, Add to Home Screen) and any desktop browser. GitHub Pages,
no network after load, no data leaves the device, original art and synthesized sound only.
