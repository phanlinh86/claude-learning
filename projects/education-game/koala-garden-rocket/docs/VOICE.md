# Mika's Garden Rocket — Voice, language and input

> **§00 GARDEN (2027-01-02) — wins over everything below.** This game is a copy of `../bunny-city-rocket/` (Bibo's City
> Rocket), re-themed to a cosy rainy-day back garden (DESIGN §00). Only words changed: **no API change**, the speech
> policy, timings, queue, lift-off rules, matcher and input layer are exactly as below. Mika is now a little **girl koala**
> (EN she/her; VI titles **"Gấu túi Mika"** only in `ui.title` / `ui.logo1`, lines just "Mika", welcome "Mình là Mika,
> một bạn gấu túi nhỏ"). Title "Mika’s Garden Rocket" / "Tên Lửa Vườn Nhà Của Gấu Túi Mika"; logo "Mika’s" / "Garden
> Rocket", "Gấu túi Mika" / "Tên Lửa Vườn Nhà"; `ui.voice` "Mika’s voice" / "Giọng của Mika".
>
> | thing | EN | VI (kindergarten word) |
> |---|---|---|
> | the isle | "giant flower(s)" in `p.any` / `rise` / counts, short "flower" in hints ("Look at the shiny flower!") | **"bông hoa khổng lồ"** (`p.any`, counts), short "bông hoa" in hints; `rise` "Nhìn kìa, hoa khổng lồ!" |
> | rocket | "watering-can rocket" | **"tên lửa bình tưới"** |
> | collected lanterns | "jar(s)" ("The red watering can in the jar!", "Three jars!") | **"chiếc lọ thủy tinh"** ("… vào lọ thủy tinh rồi!", "Ba chiếc lọ thủy tinh!") — "lọ" is the word kids know; "hũ" sounds like a food jar |
> | strawberries (count) | "strawberry / strawberries" | **"quả dâu tây"** ("4 quả dâu tây", topic "Đếm dâu tây") |
> | the sign | "sign" | "tấm biển" (the plant label) |
> | obj `can` (was kite) | "watering can" (mic also: can, cans, watering pot) | **"bình tưới"** (bare "bình tưới"; mic: binh tuoi, bình tưới nước, cái bình tưới, bình tưới cây) |
> | obj `boot` (was drum) | "rain boot" (mic: boot, boots, welly, wellies, wellington, gumboot) | **"chiếc ủng"** (bare "ủng"; mic: ủng, ung, đôi ủng, giày ủng, cái ủng, ủng đi mưa) |
> | robin | "robin" on the **shed roof**, sings "Tweedle-dee!" / "Tweet-tweet!" | **"bạn chim cổ đỏ"** on the **mái chòi** (potting-shed roof), "Líu lo!" |
> | possum | "possum" on the **washing line**, "Chitter-chatter!" | **"bạn chồn túi"** on the **dây phơi đồ**, "Chít chít!" |
> | Mika's giggle | "Hehe! Hmm-hmm!", "I am a little koala!", party "Wiggle, wiggle!" | "Hì hì! Ưm ưm!", "Mika là gấu túi con nè!", party "Lắc lư, lắc lư!" |
> | seasons (`weather.0..3`) | "Hello spring in the garden! Pitter-patter, a spring shower!", "Hello summer! The garden is sunny and warm!", "Hello autumn! Drip, drop, a rainy day in the garden!", "Hello winter! Look, it’s snowing in the garden!" | "Chào mùa xuân trong vườn! Mưa xuân lất phất rồi!", "Chào mùa hè! Vườn nhà nắng ấm quá!", "Chào mùa thu! Mưa rơi tí tách trong vườn rồi!", "Chào mùa đông! Tuyết rơi trong vườn rồi kìa!" |
>
> Initials (content `INITIAL_SKIP`, MECHANICS §00): EN flower F, umbrella U, ball B, watering can **W** (bare word = the
> name), boot left out (R / B / W); VI hoa H, bóng B, ủng **U**; ô (Ô vs dù D) and bình tưới (B = bóng) left out.
> **Tests** add a **city-word ban** on every template, every rendered key × rng × child, the name tables, nouns and mic
> words: EN bunny, city, street, rooftop, shop, lantern, carrot, kite, drum, pigeon, squirrel, balcony, wire, tin rocket,
> hop, coo-coo; VI thỏ, thành phố, phố, mái nhà, đèn lồng, cà rốt, diều, trống, ban công, bồ câu, sóc, dây điện, tưng
> tưng, gù gù. The jungle ban now allows leaves / "lá" (autumn) and "gấu" only as "gấu túi". The key `lantern` / kind
> `'lanterns'` keep their names (= the jars; `'jars'` is accepted as an alias of the kind). Below, read city words through
> this table.

Files: `game/js/i18n.js` (`KG.I18N`), `game/js/voice.js` (`KG.Voice`), `game/js/input.js` (`KG.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 100 000 checks, self-contained, exits non-zero on failure): identical key
sets, **identical `{params}`** and the same number of wordings in en / vi; every `ui.*` key that `index.html` / `ui.js` /
`main.js` / `render.js` use (legacy `ui.tapMimi`, `ui.pumpHint` excepted while main.js is rewritten); 3 wordings + `.first`
for every prompt (one target per flight); every prompt × value × first × wording × with / without the child's name (≈ 3 500);
Vietnamese diacritics, "Bé ơi" + "nhé / nhỉ / nào" + "bay / đáp" in every VI prompt, "fly" in every EN wording;
classifiers; a negative-word ban, a **jungle-word ban** (§0) and a **base-game word ban** on every string template, every rendered line and the three
source files (Mimi, duckling, pump, parachute, pennant, flag(pole), pinecone, camp, picnic, mat, meadow, marmot … and VI bơm,
cờ, quả thông, vịt, tấm thảm, cắm trại, sóc đất …); a bubble-length cap; tidy rendering (no `{x}`, "undefined", "NaN", no "a orange", capital
after a stop); every name kind × value (things, animals, colours, shapes, numbers, strawberries, lanterns, isles, moods,
surprises); `words()` (no form shared by two values, with and without diacritics) matched back by the matcher + ≈ 40 noisy kid
answers; DESIGN §6 example lines exactly; a sweep of ≈ 20 000 right / next / lantern / wrong lines (every thing kind × rule ×
flight × streak × wording); the **lift-off policy** with a fake `speechSynthesis`; the input layer (fake DOM); the parent
gate; voice queue / interrupt / noCut / log / unlock / volume / speed; the recognizer. When `content.js` exists
(rounds with `launches` / `flights` and `KG.OBJS = flower umbrella ball can boot`) the test renders the ask, every right /
next / lantern line of every target and the wrong line of every other isle of ≈ 160 `makeRound` rounds (ages 3–7, EN + VI)
+ every `makeTalk` question; the copied Mimi `content.js` (mug / lantern) or one that does not load is skipped with a note.

## 0. Wording principles (Mika)
- **Mika** is a cheerful little **girl koala** (EN she/her) who flies her **watering-can rocket** from the deck on the old
  tree stump over her back garden, through **spring → summer → autumn → winter** (§00). EN "Mika"; VI lines **"Mika"**,
  titles **"Gấu túi Mika"** (only `ui.title`, `ui.logo1` — tested). **TTS: no rewrite** — "Mika" is two ordinary
  syllables in both voices. Mika giggles ("Hehe! Hmm-hmm!" / "Hì hì! Ưm ưm!") in `poke`, `idle`; wiggles in `party`. VI
  lines are warm: "Bé ơi … nhé!", "nhỉ", "nào".
- **Positive only**, no "not" in any game line (tested). Banned: no / nope / wrong / incorrect / bad / fail / mistake /
  oops / sorry / don’t and sai / sai rồi / dở / tệ / hỏng / không đúng / chưa đúng / không phải / trật / nhầm / hư.
- **No jungle words** (the game was copied from Bobo's Jungle Rocket): every string template is tested against jungle /
  bear / treehouse / toucan / gibbon / coconut / firefly / bamboo / leaf / vine / island / morning … and VI rừng, gấu, nhà
  trên cây, dừa, vượn, đom đóm, nấm, tre, lá, dây leo, hòn đảo, buổi sáng / trưa / tối, hoàng hôn. The only exception is an
  *answer*: the monkey's home is still "in the jungle" / "ở rừng rậm" (Animal Homes topic).
- **Things (VI: classifier + noun, colour AFTER the noun)**: bông hoa, **cái ô** (umbrella; the mic also accepts the
  southern "cây dù" / "dù", "chiếc ô"), quả bóng, **bình tưới** (watering can), **chiếc ủng** (rain boot) — "bình tưới
  màu đỏ", "chiếc ủng nhỏ màu xanh dương"; shapes hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật,
  hình thoi, hình bầu dục; strawberries **"4 quả dâu tây"** (classifier quả) / "4 strawberries" ("1 strawberry"); signs
  "chữ B", "chữ a thường", "3 + 2", "số 7"; animals as the base (con bò … chim cánh cụt, sư tử, bể cá vàng; home-line
  subject "bạn cá vàng").
- **Scene words** (one phrase each, used consistently — §00 table): the isle "(giant) flower" / **"bông hoa (khổng lồ)"**
  (never "mái nhà", "sân thượng", "island" / "hòn đảo" — tested), the strawberry sign "sign" / **"tấm biển"**, rocket
  "watering-can rocket" / **"tên lửa (bình tưới)"**, lantern "jar" / **"chiếc lọ thủy tinh"** (on the garden string),
  trail "path" / "đường bay", the garden "garden" / **"vườn (nhà)"**. EN: "a red watering can", "an orange rain boot",
  "4 strawberries", "giant flower(s)", "letter B", "small a".
- **Seasons** (weather 0..3 = name kind `mood`, aliases `weather`, `season`): spring / summer / autumn / winter → "spring",
  "summer", "autumn", "winter" / **"mùa xuân", "mùa hè", "mùa thu", "mùa đông"**. The mic accepts e.g. "springtime", "fall",
  "xuân", "mùa hạ", "thu", "đông", and every form without diacritics ("mua xuan"). The old time-of-day keys (morning /
  noon / sunset / night) are read as the season in the same slot.
- **Surprises** (name kind `surprise`): robin "robin" / **"bạn chim cổ đỏ"** (sings "Tweedle-dee!" / "Líu lo!" on the
  shed roof / "mái chòi"), possum "possum" / **"bạn chồn túi"** (swings along the washing line / "dây phơi đồ", chatter
  "Chitter-chatter!" / "Chít chít!"), snowflakes "snowflakes" / **"các bông tuyết"** (a winter swirl; tap → a heart of snow).
- **Right lines only name the thing**: "A red watering can!" / "Bình tưới màu đỏ!"; homes teach the home ("The penguin lives on the
  ice!"); countSeq "Number 2!"; countSel: no name line (the collect count names it: "… Four strawberries!"). **Order (fix round
  2): the countdown at `aim`, the name line at `dock`** — when the thing is right there beside the rocket (§2.1).
- **Wrong lines** name what was tapped, then the goal: "That’s a blue umbrella. Find a red one!" / "Đây là cái ô màu xanh
  dương. Mình tìm cái màu đỏ nhé!"; countSel "That’s 3 strawberries. Find the sign with 4 strawberries!"; countSeq "That’s 4.
  Which one is 2?" / "Đây là số 4. Số 2 đâu nhỉ?".
- **Short lines** (toddlers + the speech bubble): every rendered game line ≤ 90 characters, a wrong line (name + goal) ≤ 110
  — tested; the longest today: VI 86 ("Mình cùng bay nào! Nhiều màu quá… nhưng bé nhìn hình nhé! Bé ơi, bay đến ngôi sao
  nhé!"), wrong 93.
- Numbers in prompts / names are **digits** (the signs show numerals; TTS reads them). Count runs use words.
- **Child's name**: `setChild(name)`; empty → `{child}` variants skipped, "bé {child}" → "bé" ("Bé {child} ơi" → "Bé ơi").
- **Initials (age 6–7)**: objs EN flower F, **umbrella U**, ball B, watering can W (boot left out); VI hoa H, bóng B,
  ủng U (ô and bình tưới left out — §00). Spoken with kindergarten letter names ("chữ u", "chữ bờ").
- Thing objects carry `obj` (the mechanical rename once wrote `obc:`; I18N reads `obc` too, but new code writes `obj`).

## 1. API (`KG.I18N`) — for main.js
All helpers never throw (also with `null` events) and never return a raw `{x}`; `rng` is optional (`rng.next()`, a
function, or Math.random). Events = the world event + main's context `{topic, promptKey, params, rule, mode}` (`ev2(e)`:
thing from `world.isleById(e.id).thing`). **countSeq: the number of a flight is `e.need | e.count | e.flight + 1`
(aliases `e.launch`, `e.row`) — never `params.n` / `rule.value` (that is k).**

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | a random variant; raw params are named (`{color:'red'}` → "red" + `{COLOR}` "RED" / "màu ĐỎ", `{shape}`, `{animal}`, `{home}` → "on the farm", `{n}` + `{num}` "three" + `{seq}` "1, 2, 3" + `{seqThen}` "1, then 2, then 3" / "1, rồi 2, rồi 3" + `{dotWord}` "strawberries" / "quả dâu tây", `{mood}`, `{thing:{…}}` → "a red watering can") |
| `ask(lang, promptKey, params, {first, rng})` | the question, **once per round before flight 0**. `first` → "Let’s fly! Fly to the RED one!" / "Mình cùng bay nào! Bé ơi, bay đến thứ màu ĐỎ nhé!". Unknown / missing → `p.any` "Fly to a giant flower!" / "Bé ơi, bay đến một bông hoa khổng lồ nhé!" |
| `sayNext(lang, e, rng?)` | `next {flight, left}` → "Next: red!" / "Tiếp nè: màu đỏ nhé!"; countSeq "Now 2!" / "Giờ tới số 2 nào!"; home "Next: who lives on the farm?"; countSel "Next: 4 strawberries!"; no rule → `next.any` "Next one!" |
| `sayRight(lang, e, rng?)` | `right {thing, flight, k, left, home?, count?}` → the name only (§0) |
| **`sayLiftoff(lang, rng?)`** | "Three, two, one, go!" / "Ba, hai, một, bay!" (no rng → the canonical wording). `Voice.sayLiftoff` uses it |
| **`sayLantern(lang, e, rng?)`** | `garland {thing, slot}` → "The red watering can in the jar!" / "Bình tưới màu đỏ vào lọ thủy tinh rồi!" (+ `{child}` variant); no thing → `lantern.any` |
| `sayCountUp(lang, n, kind)` | the whole count as ONE line: "One, two, three, four! Four strawberries!" / "Một, hai, ba, bốn! Bốn quả dâu tây!"; kind `strawberries` (default, alias `dots`), **`lanterns`** = the jars (alias `jars`, `garland`: "One, two, three! Three jars!" / "… Ba chiếc lọ thủy tinh!"), `isles` (the flowers) |
| **`sayFinale(lang, n, rng?)`** | "Look at our path! One, two, three! Three jars!" / "Nhìn đường bay của mình kìa! Một, hai, ba! Ba chiếc lọ thủy tinh!" |
| `sayWrong(lang, e, rng?)` / `sayWrongHint` | names it + the goal / + "Look at the shiny flower!" |
| `sayCount(lang, i)` | "One!" … "Twenty!" |
| `sayCountRun(lang, n, kind)` | "Four strawberries!", "Three jars!", "Two giant flowers!" / "Bốn quả dâu tây!", "Ba chiếc lọ thủy tinh!", "Hai bông hoa khổng lồ!" |
| `countList(lang, n)` / `seqList(n)` / `seqThen(lang, n)` | "One, two, three, four!" / "1, 2, 3" / "1, then 2, then 3" |
| `sayName(lang, thing)` / `phrase(lang, thing, opts?)` | "the red watering can"; opts `{art, color, size, who}` |
| `name(lang, kind, value)` | kinds `color, hue, shape, shapes, obj (toy), objWord, thing, dots / strawberries, lanterns, isles (giant flowers / bông hoa khổng lồ), animal, animals, word, who, home, homeAt, lives, number / n / seq, letter, sum, diff, parity, size, mood / weather / season, surprise, text / tile` |
| `words(lang, kind, value)` / `choiceWords(lang, choice)` | accepted spoken forms (lower-case + no-diacritic; numbers: digits, "số ba", "four strawberries", "4 quả dâu tây"; umbrella: "cây dù", "dù", "brolly"; seasons: "xuân", "fall"; can: "binh tuoi", "can"; boot: "đôi ủng", "welly") |
| `talkWrong(lang, choice, talk?)` | "It is blue! Good try!", "There are 4 strawberries! Good try!", "The penguin lives on the ice! Good try!" |
| `speech(lang, text)` | TTS text: letter names, + − =, "…" / " — " → ", ", ALL-CAPS → lower-case, vi "chữ B" → "chữ bờ" |
| constants | `langs, TOPICS, COLORS, SHAPES, OBJS (TOYS alias), ANIMALS, HOMES, MOODS, SURPRISES, ANIMAL_HOME, RULE_KINDS, THING_KINDS, PROMPTS, PARAMS, NAME_TABLE, NOUN, LETTER_VI, MAX_COUNT` |

**Gone (Mimi's game):** `sayPump`, `sayPennant`, `sayCamp`, `PUMP_COUNT`; keys `unfold, pumpAsk, pumpAuto, pump.blast,
chute, land, pennant, pennant.any, camp, right.pump, surprise.marmot / goat / bird, marmot.tap / goat.tap / bird.tap,
ui.pumpHint`; name kinds `pinecones, flags, mats` (now `strawberries, lanterns, isles`).
**Renamed:** `ui.tapMimi → ui.tapMika`; `sayPennant → sayLantern`; `sayCamp → sayFinale`; `pennant(.any) → lantern(.any)`;
`land → dock`; `unfold → rise`; `camp → finale`. **New:** `sayLiftoff`, keys `liftoff, dock, lantern, lantern.any, finale,
loop, rise`, surprises `robin / possum / snowflakes`. `right` never has a pump tail (a legacy `pump: false` is ignored).

### 1.1 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic, done, stars, chapter {n},
  allDone {stars}, welcome {child}, micUnsupported, micDenied, voiceMissing, tapOrSay, listening, tapMika, tapHint,
  doorHint, skip, gallery ("Our jars" / "Lọ thủy tinh của bé"), langName.en/vi`.
- **topic.\***: colors "Colour Flight" / "Bay theo sắc màu", shapes "Shape Flight" / "Bay theo hình khối", size, count
  "Strawberry Counting" / "Đếm dâu tây", animals "Animal Homes", letters "Letter Flight" / "Bay tìm chữ cái", lower, initial,
  add, sub, oddeven.
- **weather.0..3** = the chapter's season greeting (2 wordings, the first canonical; EN starts "Hello <season>", VI
  "Chào mùa …" — tested): spring shower / sunny summer / rainy autumn / snowy winter in the garden (the §00 table).
- **Prompts** (3 wordings + `.first`): `p.colors {color}`, `p.shapes {shape}`, `p.shapes5 {shape}`, `p.size {big}`,
  `p.countSeq {n}` ("Fly to 1, then 2, then 3!"), `p.countSel {n}` ("Fly to the sign with 4 strawberries!"), `p.animal
  {animal}` ("Fly to the cow!"), `p.home {home}` ("Who lives on the farm? Fly there!"), `p.letters`, `p.lower`,
  `p.initial {letter}`, `p.add`, `p.sub {n}`, `p.oddeven {parity}`; `p.any`.
- **Flight lines**: `next {what}`, `next.home {home}`, `next.seq {n}`, `next.any`; `right.thing / home / initial / sum /
  diff / parity / seq {n} / any`; `liftoff` ("Three, two, one, go!" / "Ba, hai, một, bay!"), `dock` ("Landed!" / "Đáp
  rồi!"), `lantern {thing}`, `lantern.any`, `finale` ("Look at our path!" / "Nhìn đường bay của mình kìa!"), `loop`
  ("Loop-the-loop!" / "Nhào lộn nào!"), `rise` ("Look, giant flowers!" / "Nhìn kìa, hoa khổng lồ!"), `wipe` ("Swish! New
  flowers!" / "Vèo! Hoa mới nè!").
- **Feedback**: `wrong.is / dots / seq / livesAt / starts / expr / parity / hint / any`, `goal.*`, `hint`, `idle {child}`,
  `poke` ("Hehe! Hmm-hmm!" / "Hì hì! Ưm ưm!"), `praise`, `great {child}`, `party`, `session.done {stars}`.
- **Surprises**: `surprise.robin` ("Look! A robin on the shed roof!" / "Nhìn kìa! Bạn chim cổ đỏ đậu trên mái chòi!"),
  `robin.tap` ("Tweedle-dee! Hello, robin!" / "Líu lo! Chào bạn chim cổ đỏ!"), `surprise.possum` ("Look! A possum on the
  washing line!" / "Nhìn kìa! Bạn chồn túi trên dây phơi đồ!"), `possum.tap` ("Chitter-chatter!" / "Chít chít chít!"),
  `surprise.snowflakes` ("Look! Snowflakes in the garden!" / "Nhìn kìa! Bông tuyết rơi trong vườn!"), `snowflakes.tap`
  ("A heart! The snowflakes love you!" / "Một trái tim! Bông tuyết thương bé lắm!").
- **Talk**: as the base; `talk.count` "How many strawberries?" / "Có mấy quả dâu tây nào?".

## 2. Voice (`KG.Voice`) — the proven engine, Mika's pitch, + the lift-off line
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**), `say(text, {interrupt, priority, prompt, tag, noCut, rate, pitch,
lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise `.text`), **`sayLiftoff({lang, rng, text})`**
(promise `.text`), `stop()`, `dropQueued()`, `dropTagged(tags)`, `queuedTags()`, `currentTag()`, `isSpeaking()`,
`hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`, `onVoicesChanged(fn)`, `log` (+ `KG.debug.voiceLog`) —
**every line**, also when muted / at test speed, `spoken(lang, text)`, `RATE` 0.9 / **`PITCH` 1.15**, **`LIFTOFF_RATE`
1.05**, `LIFTOFF_STALE_MS` 1600, `LIFTOFF_CUTS`, `canListen()`, `listen({lang, choices, timeoutMs})`, `stopListening()`,
`isListening()`, `onListen(bool)`, `match(…)`, `matchDetail(…)`.
**Removed:** `sayPump`, `resetPump`, `PUMP_RATE`, `PUMP_STALE_MS`, `PUMP_CUTS` (no pump). **New option** `noCut` on `say`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium preferred; Apple novelty voices (Bubbles, Zarvox, Fred …) avoided.
- Mika: **rate 0.9, pitch 1.15** (a cheerful little koala: warm, a little lower than the duckling's 1.25; above ≈ 1.3 iOS voices
  go robotic, rate < 0.85 smears Vietnamese tones).
- Queue: 1 speaking + ≤ 2 waiting normal lines (oldest dropped; > 5 s old skipped); priority lines kept up to 6 waiting,
  never the prompt; `interrupt` flushes + cancels and speaks after 50 ms (90 ms on iOS) — **except a current `noCut` line,
  which finishes; the interrupting line goes right behind it**; watchdog for a missing `onend`; Chrome desktop keep-alive
  (pause/resume every 10 s, the 15 s cut-off); page hidden → stop. Before `unlock()` only the newest line is kept; a
  `not-allowed` refusal waits for the next `unlock()`.
- Recognition: fuzzy matcher (exact / no-diacritic tokens, number words → digits, edit distance 1–2 for long single words,
  ambiguous → no match, interim matches wait 450 ms). Talk time only; the mic is hidden when `!canListen()`.
- Ducking hooks: `onStart` / `onEnd` (display text) → main ducks the music bed and switches Mika's `talk` frame.

### 2.1 The lift-off policy (`sayLiftoff`) — tested
**The order around a flight (fix round 2 — QA P2-1/P2-2, playtest R1–R5):** at `right` + `aim` (same frame) Mika says ONLY the
countdown "Three, two, one, go!" / "Ba, hai, một, bay!"; the rocket leaves 1.3 s later (`aimTime`), so the launch lands on
"go!"; the name line ("Yes! A red watering can!") is said at the **`dock`**, when the thing is visible beside the docked rocket
(countSel: none — the count line names it). The child has just answered, so a question still being spoken loses its guard at
`right` (R2) and the countdown may cut it (`sayLiftoff({cut: ['prompt', 'wrong', 'hint']})`); a count line is never cut. The
speech bubble follows the voice (`Voice.onStart`): it shows the countdown / the name line only when that line really starts.
Measured (fake synthesizer, `tests/qa/probe_voice.js`, `tests/e2e/functional.js voice_policy`): see integration.md "Fixes
applied".

The world's `aim {id}` comes 1.3 s before `launch`. main calls `KG.Voice.sayLiftoff({lang, cut})` there (nothing at `launch`):
1. ONE short line ("Three, two, one, go!" / "Ba, hai, một, bay!"), priority, tag **`'liftoff'`**, rate **1.05**, Mika's
   pitch, **noCut** — once handed to the synthesizer, no `interrupt` cuts it (only `stop()`, mute, page hidden).
2. It **cuts** a current line whose tag is in `LIFTOFF_CUTS` (`idle, hint, poke, tap, flavour, rise, dock, wipe, surprise`,
   untagged) — moot once the rocket goes; it **never cuts** `prompt` (incl. the `next` reminder), `wrong`, `count`,
   **`right`** (the short name line "A red watering can!" is the flight's learning moment) or another `liftoff`: then it waits at
   the **front** of the queue (after a waiting prompt). `opts.cut` adds tags it may cut too (main: `prompt`, `wrong`, `hint`
   — at `aim` the question has been answered).
3. At most one lift-off line waits: a newer one replaces a waiting older one (`reason: 'replaced'`).
4. A lift-off line that could not start within **1.0 s** (`LIFTOFF_STALE_MS`, playtest R3) is dropped (`stale`: a late "go!"
   would land after the dock).
5. Speed > 1 / voice off: logged only (`KG.debug.voiceLog`), like every line.

## 3. World event → line (DESIGN §5.2) — what main.js must do
**Speech policy** (proven in the sister games, carried over):
1. **Prompts are protected** (`speakPrompt`: `priority, prompt, tag 'prompt'`): the guard lasts from its start until its
   promise resolves (+150 ms); fallback 600 ms + 95 ms × chars. While protected, feedback queues behind it. The `next`
   reminder is spoken the same way (it is the question for that flight).
2. **Count lines are queued and never cut**: the countSel collect run and the finale run are `priority, tag 'count'`,
   guarded from their start (600 ms + 95 ms × chars + 400 ms). The lift-off follows §2.1 (tag `'liftoff'`, noCut).
3. **The wrong line** is `priority, tag 'wrong'`, protected from its start; ≤ 1 per 1.5 s; the same isle again (`squish`)
   is silent.
4. **Mika / surprise taps never cut a protected / count / liftoff line**: tap lines only when nothing speaks; ≤ 1 per 2 s.
5. **Praise is rate-limited** (≥ 1.2 s apart). **The right (name) line is the flight's praise.** Rare lines (`rise`,
   `dock`, `loop`, `wipe`, surprises) are droppable and only when nothing speaks.
6. **A question is repeated only while it can be answered** (`world.interactive`, phase `'play'`). Speech is log-only for
   `speed > 1`.

Flags: **I** interrupt · **Q** queue · **P** protected (guarded from its start) · **D** droppable (only when nothing speaks /
dropped by the next ask) · tag in `code`.

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then the season greeting `t('weather.'+weather)` ("Hello spring in the garden! …") | I, then Q; `flavour` (dropped by `ask`) |
| `round {round, surprise}` | bubble text `t('rise')` (shown, not spoken) | — |
| `rise {id}` | — (soft fwoosh); the chapter's very first rise of round 0: `t('rise')` rarely (≤ 1 per chapter, 40 %) | D `flavour` |
| `ask {promptKey, params, first}` | `ask(lang, promptKey, params, {first})`; bubble + voice; remember it for `pokeMika` / `idle` | **P** prompt; drops `flavour`, `right`, `lantern` |
| `next {flight, left}` | `sayNext(lang, ev2(e))` ("Next: red!", countSeq "Now 2!"); remember it as the current prompt text | **P** (as a prompt, tag `prompt`); drops `lantern` if not started |
| `right {id, thing, flight, k, left, home?, count?}` | nothing spoken: remember `sayRight(lang, ev2(e))` for the dock; the answered question (waiting or speaking) loses its guard / is dropped; waiting `right` / `idle` / `flavour` / `poke` / `tap` / `surprise` lines dropped | — |
| `aim {id}` | **`Voice.sayLiftoff({lang, cut: ['prompt', 'wrong', 'hint']})`** → "Three, two, one, go!" (one line; §2.1); the bubble shows it when it starts | tag `liftoff`, noCut |
| `launch {id}` | — (whoosh + rumble) | — |
| `dock {id, err}` | **the name line** remembered at `right` ("Yes! A red watering can!"; not in countSel); the bubble shows it when it starts. (`t('dock')` only if no name line is due — practically never) | Q behind the countdown, else I; tag `right`, never cut |
| `sink {id}` | — (falling whoosh) | — |
| `count {i}` (collect, countSel) | on the first collect `count` only: `sayCountUp(lang, n, 'strawberries')` ("One, two, three, four! Four strawberries!") — n = the thing's strawberries; later `count` events: pip only | **P** count, Q |
| `homeBadge {home}` | — (badge chime; the right line named the home) | — |
| `garland {id, slot, thing}` | `sayLantern(lang, ev2(e))` ("The red watering can in the jar!") — **skipped in countSel** (the count run was the praise), when a `next` / `ask` is already waiting, **while another flight of the round follows** (its `next` is due) and **when the finale follows** (the last flight's lantern arrives in `collect`; the finale count says it — QA P3-3) — so in practice a sound + sparkle only | Q, D `lantern` |
| `finale` | `sayCountUp(lang, garland.length, 'lanterns')` ("One, two, three! Three jars!"); on a chapter's **first** finale `sayFinale(lang, n)` ("Look at our path! One, two, three! Three jars!"); the finale `count {i, camp: true}` events (one per stop) are pips only | **P** count, Q; drops `lantern`, `dock`, `flavour` |
| `loop` | `t('loop')` **rarely** (chapter's round 0 only), only when nothing speaks | D `loop` |
| `homeLand` | — (soft "pomf") | — |
| `fireworks {x, y}` | — (sparkly crackle) | — |
| `roundDone {stars}` | **no line** (stars fly) | — |
| `wipe {mood}` (the season wipe) | `t('wipe')` rarely (chapter 1 round 0, then ≤ 1 in 4), only when nothing speaks | D `wipe` |
| `wrong {id, got, want, streak}` | `sayWrong(lang, ev2(e))`; the miss that brings the hint: `sayWrongHint`; countSeq "That’s 4. Which one is 2?" (pass `flight`) | I unless protected / liftoff, then **P** `wrong`; ≤ 1 per 1.5 s |
| `squish` | — (same isle again within 1 s) | — |
| `soft {x, y}` | — (soft tick) | — |
| `pokeMika` | phase play + interactive: repeat the current prompt / next line (not while it is still spoken); during a protected / count / liftoff line: queue it once; otherwise `t('poke')` ("Hehe! Hop, hop!") only when nothing speaks | rule 4, tag `poke` |
| `hint {id}` | nothing when the wrong line already pointed at it; else `t('hint')` | Q priority `hint` |
| `idle {n}` | `t('idle') + ' ' + the current question WITHOUT the chapter's first-ask opener` (the plain `ask` wording / the `next` line; ≤ 4 times, pause after the 5th) | Q `idle` |
| `robin` / `robinTap` | `t('surprise.robin')` / `t('robin.tap')` | Q `surprise` (never over a protected prompt) / tap rule 4 `tap` |
| `possum` / `possumTap` | `t('surprise.possum')` / `t('possum.tap')` | same |
| `snowflakes` / `snowflakesTap` | `t('surprise.snowflakes')` / `t('snowflakes.tap')` | same |
| pause → resume | play: the prompt / next line; collect (not countSel): the name line again; Talk: the question while unanswered | priority |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | Q, P |
| `talkAsk {n}` | repeat the Talk question (n ≤ 3) | I |
| `talkResult` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice, talk)` | I |
| `levelDone` | `t('great')` | Q |
| `sessionDone {stars}` | `t('party')`, then `t('session.done', {stars})` | I, then Q |

**What is rare** (all droppable, only when nothing speaks): `rise` (≤ 1 per chapter),
`loop` (chapter's round 0), `wipe` (≤ 1 in 4), the `finale` head (a chapter's first finale), surprise appear lines
(one surprise round per chapter). Never spoken: `launch`, `sink`, `homeBadge`, `homeLand`, `fireworks`, `roundDone`,
`squish`, `soft`, later `count` events.

**Headline rules for main.js**: one question per round (`ask`; its `.first` wording is short — "Let’s fly!" + the ask with
the key word), a short `next` before every later flight; at `aim` ONLY the countdown (`Voice.sayLiftoff`), at `dock` the
name line (it only names the thing, is never cut and is the flight's praise); counts
(countSel collect, finale) are ONE line each, never one line per `count` event; everything decorative is rare and droppable.

**API changes main.js must apply** (from Mimi's main.js): drop the `pumpAsk` / `pump` / `pumpAuto` / `chute` / `land` /
`unfold` / `pennant` / `camp` cases and every `Voice.sayPump` / `Voice.resetPump` / `I18N.sayPump` call; `aim` →
`Voice.sayLiftoff({lang})`; `garland` → `I18N.sayLantern` (tag `lantern`); `finale` → `sayCountUp(lang, n, 'lanterns')`
/ `sayFinale`; collect count → `sayCountUp(lang, n, 'strawberries')` (`'pinecones'` / `'flags'` are gone and fall back to
strawberries); `dropTagged(['pennant', …])` → `['lantern', …]`; `T('ui.tapMimi')` → `T('ui.tapMika')`; remove `ui.pumpHint`;
`pokeMimi` → `pokeMika`; marmot / goat / bird → robin / possum / snowflakes (+ `…Tap`); events carry `flight` (I18N still
accepts `launch`); do not pass `rapidTaps` to `Input.attach`.

## 4. iOS / Safari findings (the 22 Nov 2026 survey, re-checked against this game's needs 1 Dec 2026)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+) — `Audio.unlock()` sets it. While the mic listens `voice.js`
  switches to `'play-and-record'` and restores the previous type afterwards.
- **speechSynthesis gesture unlock**: `unlock()` in the first `pointerup` / `touchend` / `click` speaks a silent `' '`; a
  line refused with `not-allowed` is kept and spoken on the next `unlock()`; lines queued before the first tap are
  re-timestamped (the welcome survives a slow first tap). Before the unlock only the newest line is kept.
- **Voices (iOS 18 → 26)**: iOS 26 still ignores the voice picked in Spoken Content for web speech, and downloaded Enhanced
  / Premium voices are often missing from `getVoices()` since iOS 18 — so `voice.js` always sets `utterance.voice` by name
  and pins `utterance.lang`. Vietnamese **Linh** is built in; if it is missing, parents install it in **Settings ›
  Accessibility › Spoken Content › Voices › Vietnamese**, then reload (`ui.voiceMissing`). The list fills late:
  `voice.js` polls `getVoices()` for 6 s. Check on a device that "Ba, hai, một, bay!" at rate 1.05 keeps its tones clear.
- **Short lines back to back**: each `speak()` after `cancel()` needs a 50–90 ms gap on Safari or it is dropped (kept); iOS
  can delay `onstart` 100–300 ms per utterance — the lift-off is ONE line (not "Three!" "Two!" "One!") for this reason, and
  noCut covers the window between `speak()` and `onstart`.
- **Speech recognition** (`webkitSpeechRecognition`) needs **Siri & Dictation** on, usually a network, and is **missing in
  Home-Screen mode** → `canListen()` false; `not-allowed` disables it for the session. `interimResults` on iOS Safari behave
  inconsistently — the matcher takes any final / the 450 ms-settled interim. After audio playback a recognizer may stop
  delivering results on the next cycle → a fresh recognizer per `listen()`, `Voice.stop()` before listening, a timeout
  always resolves, tap answers always work (the mic is only used in Talk time). `vi-VN` results often lack diacritics
  ("con dieu", "cai trong", "bong tuyet", "cai o") — the matcher compares stripped forms.
- WebKit: after backgrounding the synthesizer can stay paused → `cancel()` + `resume()` on return. iPadOS desktop UA:
  `MacIntel` + `maxTouchPoints > 1`. No regex look-behind (iOS < 16.4) — tested.

Sources: [Apple Developer Forums 804648 (iOS 26 voice regression)](https://developer.apple.com/forums/thread/804648),
[764438 (voices missing from Web Speech since iOS 18)](https://developer.apple.com/forums/thread/764438),
[775699 (unclear interimResults in iOS Safari)](https://developer.apple.com/forums/thread/775699),
[802555 (iOS 26.1 beta Safari audio input broken)](https://developer.apple.com/forums/thread/802555),
[Readium: SpeechSynthesis in browsers and OSes](https://readium.org/speech/docs/WebSpeech.html), MDN `AudioSession.type`.

## 5. Input (`KG.Input`) — one-finger TAP, judged on pointer DOWN
```js
const detach = KG.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px
  down:   (x, y, ev) => world.pointerDown(x, y), // the PRESS is judged at once (isle / rocket+Mika / surprise / soft)
  move:   (x, y, ev) => world.pointerMove(x, y),
  up:     (x, y, ev) => world.pointerUp(x, y),
  cancel: ()         => world.cancelDrag(),      // pointercancel, blur, hidden, rotation
  hover:  (x, y)     => {}
  // rapidTaps: not passed (default off) — no multi-tap phase in this game
});
detach.cancel(); detach.isActive(); detach();
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event.** `down` fires synchronously inside `pointerdown` (`touch-action: none`, `preventDefault`, pointer capture) — no tap
delay; every quick tap is its own down/up (tested: 12 taps → 12 downs + 12 ups, no double-tap zoom). **One active
pointer**: extra fingers are ignored (a resting hand never taps a second isle). `rapidTaps` is kept, harmless and off by
default. A stuck pointer is recovered (new primary touch, missing touch, silence ≥ `Input.STALE_MS` 6 s). Targets
`button, .screen, #hud, .no-game-input` are skipped (HUD, speech bubble and menus never reach the canvas). Touch + mouse
fallback without `PointerEvent`.
- `kidProof()`: blocks pinch, double-tap zoom (CSS `touch-action: manipulation` + a < 320 ms touchend guard + `dblclick`),
  long-press callout / selection, rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
  `holdButton(el, ms = 2000, onDone, onProgress)` → `off()`: the parent gate (tested).
- Functional QA must drive **real CDP touch events** (a tap on an isle at `debug.isleScreen(id)`).

## 6. Adding a thing / a language
- New obj: `OBJS`, `NAMES.*.obj | objWord`, `WORDS.*.obj`, the test's `OBJS` / `VI_NAMES.obj` / `EN_NAMES.obj` /
  `OBJ_INITIAL`. New animal: `ANIMALS`, `ANIMAL_HOME`, `NAMES.*.animal | animals | word | who`, `WORDS.*.animal`. New
  surprise: `SURPRISES`, `NAMES.*.surprise`, `WORDS.*.surprise`, keys `surprise.<x>` + `<x>.tap`.
- New prompt: `PROMPTS` + `p.x` (3 wordings) and `p.x.first` in both languages; the test's `PROMPT_VALUES`; a `nextWhat`
  branch for `sayNext`.
- New rule kind: `RULE_KINDS`, `goal.<kind>` in both languages, `sayRight` / `wrongIs` / `goalParams` / `nextWhat` branches.
- New language: `LANGS`, every `NAMES[xx]` table, `NOUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, a complete `STR[xx]`
  (identical key set, params and wording count — tested), `CHILD_FALLBACK[xx]`, `seqThen` joiner; `voice.js`: `LANG_TAG`,
  `PREFERRED`.
