# Mimo's Oasis Tower — Voice, language and input

Files: `game/js/i18n.js` (`OT.I18N`), `game/js/voice.js` (`OT.Voice`), `game/js/input.js` (`OT.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 47 000 checks incl. the content sweep). They cover:
- every key in both languages, with identical key sets; every key the game code (main / ui / render / content / world /
  index.html) asks for exists
- every prompt key × every value, with all params filled; `p.sound` with `{animal}`, `{animal, sound: sound id}`,
  `{sound: sound id}` and `{sound: animal id}`
- every name kind × value: name, spoken forms, digits, no-diacritic forms
- every oasis animal: name with classifier, bare name, spoken forms with and without diacritics, its sound (as a question
  phrase, as a short reaction, and as an accepted spoken answer); no spoken form is shared by two animals; near pairs
  (rùa / lừa, cáo / cú, fox / frog) stay apart
- `sayStack` / `sayWrong` / `sayTap`: exact lines, plus a sweep over all 11 topics
- **every round and Talk time the real `content.js` makes** (ages 3–7, both languages), and `OT.ANIMAL_SOUND` = the
  sound ids i18n knows
- **no farm word left** (EN text: farm, barn, hoist, hook, crate, carrot, bunny, hen, chicken, robin, sunflower, hay, egg,
  cow, pig, sheep, horse, cat, moo, oink, baa, cluck, neigh, meow, windmill, rope …; VI text: nông trại, thùng, thỏ, cà
  rốt, trứng, hướng dương, ròng rọc, móc câu, gà, bò, heo, lợn, cừu, ngựa, mèo, chim cổ đỏ, ụm bò …) and no word of the
  older games (reef, cake, koala, Koko, candy, Lulu, jungle …; letter-bounded, so "trong" ≠ "ong", "các" ≠ "cá")
- garbage events, never-negative wording, Vietnamese diacritics present
- the EN/VI matcher, the voice queue and interrupt with a fake `speechSynthesis`, the recognizer, the tap/drag input
  rules and the parent hold gate

The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from Momo's Farm Tower / Pip's Reef Tower.
All wording is new for the desert oasis.

## 0. Wording principles (Mimo)
- **Mimo** is a cheerful little monkey boy (cocoa fur, straw sun hat, sage vest). His name is written **and spoken**
  "Mimo" in both languages. Vietnamese introduces him as "khỉ Mimo" ("Mình là khỉ Mimo"); the logo is
  "Mimo’s / Oasis Tower", vi "Khỉ Mimo / Xếp Tháp Ốc Đảo"; title "Mimo’s Oasis Tower" / "Tháp Ốc Đảo của Mimo".
  Voice: **pitch 1.2, rate 0.9** (a young, bright boy's voice; see §2).
- **Tapping is the verb.** A tap sends a block to the **palm seesaw** (the block hops onto the pad, a coconut drops on
  the other end, the block flies onto the tower), so most prompts have a "Tap the …" / "Bé chạm vào …" wording (tested:
  ≥ 10 prompt keys per language). `miss` / `stillDrag` give ONE instruction: tap, the seesaw does the rest.
- **Short and concrete**: ≤ 13 words per key (tested), with the key word last ("Find the **red** block!").
- **Reaction lines are tiny**, so they never cut off the next prompt:
  - A landing is the name plus one sound / praise word: "Red! Plonk!" / "Màu đỏ! Cộp!". From the 2nd block on, a plain
    name (colour, shape, size, animal, letter) also counts the tower (DESIGN §6): "Red! Two blocks tall!" / "Màu đỏ! Tháp
    cao hai tầng rồi!" (`stack.tall`, ≤ 7 words EN / 9 VI). Numbers, dates, sums, sound, first-letter and small-letter
    lines never add the height, so two numbers never collide.
  - A wrong block clacks on the top edge and bonks off: "Clack! That’s blue. Find red!" / "Tưng! Khối màu xanh dương.
    Tìm màu đỏ nhé!" (≤ 10 EN words; VI ≤ 15 syllables because "chà là" has two).
  - The finished tower is counted once, by `sayTowerDone` (≤ 12 words for 6 blocks).
- **Oasis vocabulary**:
  - EN: tap / **block** / **tower** / on top / **palm seesaw** / **coconut** / **golden mango** / **dates** / **desert
    flowers** → **butterflies** / **super hop** + **munch** / **desert breeze** / **little sparrow** / **baby camel** /
    morning–noon–sunset–night at the **oasis** over the **dunes**.
  - VI: chạm / **khối** (đá) / **tháp** / lên trên / **bập bênh** / **dừa** / **quả xoài vàng** / **quả chà là** /
    **hoa sa mạc** → **bươm bướm** / nhảy thật cao + **măm măm** / **gió sa mạc** / **chim sẻ** / **lạc đà con** /
    **ốc đảo**, **đồi cát**.
  - Count tokens on blocks are **dates**, vi **quả chà là** ("khối có ba quả chà là"; "ba chà là" / "ba chấm" also
    accepted). Stars are only the score ("ngôi sao").
- **Classifiers**: a block is "khối": "khối màu đỏ", "khối có hình ngôi sao", "khối số năm", "khối to". Animals always
  take "con" ("con lạc đà", "con cáo sa mạc"), colours take "màu", shapes "hình", letters "chữ".
- **Never negative.** Mimo says the bonk word, names what bonked, then repeats the goal. Maths asks never give the
  answer away; a sound ask repeats the sound, never the animal. Banned words (tested): no / not / wrong / bad / fail /
  incorrect / mistake / oops / fall / crash / broken, and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ /
  ngã / rơi mất. The tower never falls, and Mimo never says it might.
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!". Every prompt key has a "Bé ơi /
  nhé! / nào!" wording (tested). Bonk word **"Tưng!"** (EN "Clack!" / "Boing!"); landing **"Cộp!"** (EN "Plonk!").
  Praise uses **{child}** ("Bé Mai xây tháp giỏi quá!"); every `great` / `idle` / `talk.right` / `session.done` list has
  a name and a no-name variant.
- **3 wordings** for every prompt key, all different (tested).

### Oasis animals (`animal` kind) and their sounds
`OT.ANIMAL_SOUND` (content.js) holds **sound ids** (DESIGN §5.1); `p.sound` asks "Who says hee-haw? Find that block!" /
"Bé ơi, bạn nào kêu hí ha nhỉ?". After the right block lands: "The donkey! Hee-haw!" / "Con lừa! Hí ha!".
| id | EN | VI | sound id → question phrase EN / VI | short sound after a landing | also accepted by the mic |
|---|---|---|---|---|---|
| camel | camel | con lạc đà | — (asked by name) | — | camels, baby camel · lạc đà, lạc đà con, chú lạc đà |
| donkey | donkey | con lừa | heehaw → says hee-haw / kêu hí ha | Hee-haw! / Hí ha! | burro, hee haw, heehaw · lừa, lừa con, hí ha |
| owl | owl | con cú | hoot → says hoo-hoo / kêu cú cú | Hoo-hoo! / Cú cú! | owly, hoot, hoo hoo · cú, cú mèo, cú cú |
| goat | goat | con dê | maa → says maa / kêu be be | Maa maa! / Be be! | billy goat, maa · dê, dê con, be be |
| frog | frog | con ếch | ribbit → says ribbit / kêu ộp ộp | Ribbit ribbit! / Ộp ộp! | froggy, ribbit · ếch, ếch con, ộp ộp |
| duck | duck | con vịt | quack → says quack / kêu cạp cạp | Quack quack! / Cạp cạp! | ducky, duckling, quack · vịt, vịt con, cạp cạp |
| fox | fennec fox | con cáo sa mạc | — (asked by name) | — | fox, fennec, foxy, desert fox · cáo sa mạc, con cáo, cáo |
| tortoise | tortoise | con rùa | — (asked by name) | — | turtle, tortie · rùa, rùa con, rùa cạn |

Notes:
- **The VI owl sound "cú cú" contains "cú"**: that is the real nursery onomatopoeia (DESIGN §6), so it is the one allowed
  give-away (the test exempts exactly vi + owl). Every other phrase never names its animal.
- **Sounds as answers**: "hee haw!", "ộp ộp!", "be be!" are accepted for their animal, with and without diacritics
  ("hi ha", "op op", "cap cap"). The matcher turns "-" into a space, so "hee-haw" = "hee haw".
- **No-diacritic forms** ("lac da", "lua", "cu", "ech", "cao", "rua") are all accepted; "con" / "chú" alone match nothing.
- **No sound**: `p.sound` / `talk.sound` for camel, fox, tortoise fall back to `p.animals` / `talk.animalsAny`.
  `I18N.sound / clue / hasSound` take an animal id, a sprite id (`animal_owl`) or a sound id.
  `I18N.SOUND_IDS` = `['heehaw','hoot','maa','ribbit','quack']`.

## 1. API for main.js (exact event fields)
General API:
- `OT.I18N.t(lang, key, params, rng?)`
- `name(lang, kind, value)`, `sound(lang, animalOrSound)`, `clue(lang, animalOrSound)`, `hasSound(x)`, `words(lang, kind, value)`
- `has(lang, key)`, `speech(lang, text)`, `setChild(name)`, `talkWrong(lang, kind, value)`
- `phrase(lang, kind, value, block)`, `wordEntry(lang, id)`

Name kinds: `color, shape, size, animal, number, dots, stars, letter, text, sum, diff, parity, word`.

Tower helpers, all `(lang, ev, rng?)`. They never throw, and never return '' or a raw `{x}`:
- `sayStack(lang, ev)`: ev `{ n, nameKind, nameValue, block?, topic, promptKey, params }`. `n` (tower height) is
  spoken for plain names from n ≥ 2 ("Red! Two blocks tall!").
- `sayTowerDone(lang, n)`: "One, two, three, four! We reached the golden mango!" / "Một, hai, ba, bốn! Tới quả xoài
  vàng rồi!". Takes `n` or `{n}`; with no n it says `t('towerDone')`.
- `sayWrong(lang, ev)`: ev `{ nameKind, nameValue, want:{kind, value}, block?, topic, promptKey, params, streak }`.
- `sayTap(lang, ev)`: ev `{ nameKind, nameValue, block? }` (also used for `grab` and the tap that sends a block).
- `sayCount(lang, i)` = `t('count.' + i)` ("One!" … "Twelve!"), used for the desert-flower count.
- Aliases: `sayFound` / `sayGo` / `sayCorrect` = `sayStack`, `sayGrab` / `sayFlip` = `sayTap`, `sayMismatch` = `sayWrong`.

### Event keys (EN + VI) and aliases kept for older code
| key | EN [0] | VI [0] | alias (same text) |
|---|---|---|---|
| `seesaw` (**renamed from `hook`**) | Boing! Up it flies! | Bập bênh… bay lên nào! | `hook` — speak only on the FIRST send of a session |
| `mango` | Hop! The golden mango is on top! | Nhảy tót! Xoài vàng lên đỉnh rồi! | `monkey` |
| `flowers` | Little flowers! Let’s count them! | Hoa sa mạc xinh quá! Mình cùng đếm nhé! | `candles` |
| `blow` (super hop + munch) | Super hop! Munch munch… yummy mango! | Nhảy thật cao nào! Măm măm… xoài ngon quá! | — |
| `flowersOut` | Look! The flowers turn into butterflies! | Nhìn kìa! Hoa hóa thành bươm bướm! | `candlesOut` |
| `sprinkles` (baby camel) | Look, the baby camel says hooray! | Nhìn kìa, bạn lạc đà con vui quá! | `bloom` |
| `clear` | Bye-bye, tower! Hop, hop, away! | Tạm biệt tháp! Các khối nhảy đi nào! | — |
| `surprise.bird` | A little sparrow came to visit! | Có bạn chim sẻ nhỏ ghé chơi nè! | `surprise.butterfly` |
| `bird` | A sparrow on our tower! Tap it! | Chim sẻ đậu trên tháp! Bé chạm thử nhé! | `butterfly.land` |
| `bird.tap` | Cheep cheep! Bye-bye, little sparrow! | Chíp chíp! Tạm biệt chim sẻ! | `butterfly.tap` |
| `surprise.breeze` | Whoosh, a desert breeze! | Vù vù, gió sa mạc thổi tới! | — |
| `gust` | Whoa, a breeze! I’ve got it! | Ui, gió mạnh quá! Mimo giữ tháp nè! | — |
| `ui.tapMimo` | Tap Mimo to hear it again | Chạm vào Mimo để nghe lại nhé | `ui.tapLulu` |
| `stack.tall` | {it}! {tall} blocks tall! | {it}! Tháp cao {tall} tầng rồi! | — (used inside `sayStack`) |

Key set: identical to Momo's Farm Tower except **`hook` → `seesaw`** (the old key stays as an alias with the same text,
so main.js keeps working until it asks for `seesaw`). No other key was added or removed.

### 1.0 World event → line
World events already carry `nameKind` / `nameValue` (DESIGN §5.2). main adds `topic`, `promptKey` and `params` of the
current ask, and optionally `block`. With `block`, content's `word` / `initial` are used.

| world event | line |
|---|---|
| `level` | `t('ui.chapter', {n}) + '. ' + t('topic.' + topic)`, then `t('weather.' + level)`: 0 "Good morning, oasis!", 1 "Sunny noon at the oasis!", 2 "The sun is going down over the dunes!", 3 "Good night, stars! Let’s build one more!" (vi "Chào buổi sáng, ốc đảo ơi!", "Buổi trưa nắng vàng ở ốc đảo!", "Mặt trời lặn sau đồi cát rồi!", "Chào các vì sao! Mình xếp thêm một tháp nhé!") |
| `round` (+ `surprise`) | `t('surprise.breeze')` / `t('surprise.bird')` |
| `deal` (round start) | `t('deal')` "Let’s build a tower up to the golden mango!" (only on the first deal of a round) |
| `ask` | `t(promptKey, params)` (protected prompt) |
| `grab` / `tapPiece` | `sayTap(lang, ev)` (short, never interrupts the prompt) |
| first seesaw send of the session | optional `t('seesaw')` "Boing! Up it flies!" (not protected, never over a prompt) |
| `miss` | `t('miss')` "Just tap the block, the seesaw sends it up!" (rate-limited) |
| `stillDrag` | `t('stillDrag')` "Let go, and the seesaw sends it up!" |
| `stack` | `sayStack(lang, ev)`; on the LAST block, say `sayTowerDone(lang, n)` instead |
| `wrong` | `sayWrong(lang, ev)`; after 2 misses `hint` follows → `t('hint')` |
| `idle` | `t('idle') + ' ' + prompt` |
| `pokeMimo` | repeat the prompt (`ui.tapMimo` is the bubble hint) |
| `gust` | `t('gust')` |
| `bird` / `birdTap` | `t('bird')` / `t('bird.tap')` |
| `towerDone {n}` | `sayTowerDone(lang, n)` (interrupt) |
| `mango` | `t('mango')` when Mimo is quiet |
| `count {i}` | optional `t('flowers')` once before i = 1, then `sayCount(lang, i)` per flower (or chimes only) |
| `superHop` / `munch` | `t('blow')` "Super hop! Munch munch… yummy mango!" |
| `flowersOut` / `sprinkles` | optional `t('flowersOut')` / `t('sprinkles')` (the baby camel walks through) |
| `roundDone` | star chime only; `t('great')` is available |
| `clearBlock` | optional `t('clear')` once |
| `talk` / `talkAsk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, kind, value)` |
| `sessionDone` | `t('party')` "Flower party time!", then `t('session.done', {stars})` |

UI keys: every `ui.*` key, including `ui.welcome` ("Hi! I am Mimo the little monkey. Let’s build an oasis tower!" /
"Chào bé! Mình là khỉ Mimo. Mình cùng xếp tháp ở ốc đảo nhé!"), `ui.voice` ("Mimo’s voice" / "Giọng của Mimo") and
`ui.dragHint` ("Tap a block, and the palm seesaw sends it up to the tower").

### 1.1 Prompt keys and params (each has 3 wordings; a missing param falls back to `p.any`)
| key | params | example EN / VI |
|---|---|---|
| `p.colors` | `{color}` | Find the red block! · Bé ơi, tìm khối màu đỏ nhé! |
| `p.shapes` | `{shape}` | Put the star block on top! · Bé ơi, đặt khối có hình ngôi sao lên trên nhé! |
| `p.countUp` | `{n}` | Count up! Block number 2! · Đếm lên nào! Bé tìm khối số 3 nhé! (every wording says count) |
| `p.count` | `{n}` | Find the block with 3 dates! (1 → "1 date") · Bé tìm khối có 3 quả chà là nhé! |
| `p.animals` | `{animal}` | Find the camel block! · Bé ơi, tìm khối có con lạc đà nhé! |
| `p.sound` | `{animal, sound: sound id}` (either is enough) | Who says hee-haw? Find that block! · Bé ơi, bạn nào kêu hí ha nhỉ? |
| `p.size` | `{size}` | Find the big block! · Bé ơi, tìm khối nhỏ nhé! |
| `p.letters` | `{letter}` | Find the letter B! · Bé ơi, tìm khối chữ B nhé! (TTS "chữ bờ") |
| `p.lower` | `{letter}` (capital) | Big letter B! Find its small letter! |
| `p.initial` | `{letter}` | Which one starts with the letter C? Tap it! · Bạn nào bắt đầu bằng chữ L? Bé chạm nhé! |
| `p.add` / `p.sub` | `{a, b}` (+ `op` '−') / `{text}` / `{expr}` | What is 2 + 3? Tap the answer! |
| `p.oddeven` | `{parity}` | Find an odd number! · Bé ơi, tìm số chẵn nhé! |

### 1.2 What Mimo says when a block lands / bonks off (short on purpose)
| topic | stack | wrong |
|---|---|---|
| colors | Red! Plonk! · (n ≥ 2) Red! Two blocks tall! / Màu đỏ! Tháp cao hai tầng rồi! | Clack! That’s blue. Find red! / Tưng! Khối màu xanh dương. Tìm màu đỏ nhé! |
| shapes | Star! Yes! / Hình trái tim! Tháp cao ba tầng rồi! | Clack! That’s an oval. Find the star! |
| count (dates) | Three dates! Plonk! / Ba quả chà là! Cộp! | Clack! That’s two dates. Find three dates! / Tưng! Hai quả chà là. Tìm ba quả chà là nhé! |
| count-up | Three! Plonk! / Số ba! Cộp! | Clack! That’s three. Find number two! |
| animals | Camel! Hello, friend! / Con lạc đà! Chào bạn nhé! · Goat! Two blocks tall! | Clack! That’s the frog. Find the camel! / Tưng! Con ếch. Tìm con cáo sa mạc nhé! |
| sound (`p.sound`) | The donkey! Hee-haw! / Con ếch! Ộp ộp! | Clack! That’s the goat. Who says hee-haw? / Tưng! Con dê. Bạn nào kêu ộp ộp nhỉ? |
| size | Big block! Plonk! / Khối nhỏ! Cộp! | Clack! That’s the small one. Find the big one! / Tưng! Khối nhỏ. Tìm khối to nhé! |
| letters | Letter B! Plonk! (TTS "letter bee") / Chữ B! Cộp! | Clack! That’s letter C. Find letter B! |
| lower | Small b! Plonk! / Chữ b thường! Cộp! | Clack! That’s small d. Find small b! |
| initial | F is for fox! / Chữ R, rùa! | Clack! O is for owl. Find letter C! / Tưng! Dê, chữ D. Tìm chữ T nhé! |
| add / sub | 2 + 3 is five! / 7 − 3 bằng bốn! | Clack! That’s six. What is 2 + 3? |
| oddeven | Seven is odd! / Tám là số chẵn! | Clack! Four is even. Find an odd one! |

## 2. How voices are chosen
The voice list is read with `getVoices()` at init, on `voiceschanged`, and every 250 ms for 6 s (iOS fills the list
late). Each voice gets a score:
- the language prefix must match
- exact `en-US`/`vi-VN`: +6
- preferred names: en Samantha, Nicky, Karen, Ava…, Google US English, Microsoft Aria/Jenny; vi **Linh**, Google Tiếng
  Việt, Microsoft HoaiMy/An
- Enhanced/Premium/Natural: +12; Google off iOS: +8; local: +3
- Apple novelty voices (Fred, Albert, Bubbles, Zarvox, Eddy, Flo, Grandma…): −60

**Utterances**: **rate 0.9, pitch 1.2** (`OT.Voice.RATE` / `PITCH`). That makes Mimo, a little monkey boy, young and bright. Above ≈ 1.3
iOS voices sound robotic, and below rate 0.85 Vietnamese tones smear. `volume` = `Voice.setVolume()` (the game's volume
slider).

**Queue**:
- One line speaks, ≤ 2 wait. The oldest non-priority line is dropped, and non-priority lines older than 5 s are skipped.
- `interrupt` flushes + cancels, then speaks after 50–90 ms; `dropQueued()` drops the waiting lines.
- A watchdog ends lines iOS never ends. Chrome desktop gets a keep-alive. A hidden page stops speech.

**Spoken text** = `Voice.spoken(lang, text)` = `I18N.speech`:
- letters: "letter B" → "letter bee", vi "chữ B" → "chữ bờ"; "T is for" → "tee is for"
- + − =, and "…" → a pause
- English letter B is spoken "bee" (the code rename bee → bird had turned it into "bird"; fixed and tested)

Every line is logged (`Voice.log`, `OT.debug.voiceLog`), also when muted.

## 3. Vietnamese letter names (kindergarten phonics, "đọc theo âm")
a · ă→**á** · â→**ớ** · b→**bờ** · c→**cờ** · d→**dờ** · đ→**đờ** · e · ê · g→**gờ** · h→**hờ** · i · k→**ca** · l→**lờ** ·
m→**mờ** · n→**nờ** · o · ô · ơ · p→**pờ** · q→**quờ** · r→**rờ** · s→**sờ** · t→**tờ** · u · ư · v→**vờ** · x→**xờ** · y→**i dài**.
The screen shows the letter ("chữ B") and the voice says the phonics name. The mic also accepts alphabet names (bê, xê…).

`initial` words: content.js owns the live list (`OT.WORDS`, oasis animals). i18n has the same default (DESIGN §5.1):
- en: camel C, donkey D, owl O, goat G, frog F, duck D, fox F, tortoise T
- vi: lạc đà L, lừa L, cú C, dê D, ếch Ê, vịt V, cáo C, rùa R (no digraph words; "ếch" starts with Ê once the tone mark
  is ignored; the fox word is plain "cáo", the display name stays "con cáo sa mạc")
- Some initials repeat (en D/F, vi L/C), so content.js keeps the initials unique inside one choice set.

`name(lang, 'word', x)` works with **any** id content uses: a word, an `id`, a `sprite`, an animal id, a word from the
other language (mapped through the shared id), or an `[{id, en, vi}]` list. An unknown id is shown readable
("mango_cloud" → "mango cloud").

## 4. Speech recognition (Talk time, optional)
`listen()` creates a **new** `SpeechRecognition || webkitSpeechRecognition` each time:
- en-US/vi-VN, interim results, 5 alternatives; TTS is stopped first
- a final match resolves at once; an interim match waits 450 ms; 7 s timeout
- `not-allowed` turns `canListen()` off for the session
- `navigator.audioSession.type = 'play-and-record'` while listening, restored afterwards

Matcher order: exact tokens > diacritic-free > number words as digits > edit distance on long words; a longer matching
form scores higher than a shorter one ("cá voi" beats "cá"), and at equal score the later word wins.
- `=word` forms match the whole utterance only (en "to" → 2, vi "không" → 0).
- Ties at the same position are ambiguous and match nothing.
- Choices `{id, kind, value}` use `words()`.
- `dots` choices accept "three dates" / "three dots" / "three spots" / "ba quả chà là" / "ba chà là" / "ba trái chà là" /
  "ba chấm" / "ba hạt" and plain numbers.

## 5. iOS / Safari notes (re-checked 14 Nov 2026 for iOS 18 / 26 Safari and the Safari 27 notes)
**Speaking**
- `speechSynthesis` works in Safari tabs and Home-Screen web apps on iOS 17, 18 and 26.
- **iOS 26 regression**: the system ignores the voice the user picked in Settings for synthesized speech
  (`AVSpeechSynthesisVoice`, Apple forum thread 804648). We always set `utterance.voice` by name from `getVoices()`,
  so Mimo's voice does not depend on that setting.
- **Safari 27 release notes**: Safari fixed a bug where `speechSynthesis.cancel()` also removed utterances queued by
  later `speak()` calls. Older Safari still has the bug, so we keep the 90 ms gap between `cancel()` and the next
  `speak()` on iOS for `interrupt`. Do not remove it.
- Downloaded Enhanced/Premium voices are still mostly missing from `getVoices()` (WebKit bug 290497). Samantha and Linh
  are built in. When `hasVoice('vi') === false`, show `ui.voiceMissing`.
- The first `speak()` must come from a gesture. `unlock()` in the first `touchend`/`click` speaks a silent `' '`, and a
  line refused with `not-allowed` is kept and spoken on the next `unlock()`. A `pointerdown` is not enough on every iOS version,
  so call `unlock()` on `pointerup`/`touchend` (main's first-gesture handler) — a TAP to send a block ends in exactly
  such a `pointerup`.
- After the app was in the background the synthesizer can be stuck paused. On `visibilitychange` back we `cancel()` +
  `resume()`.
- Safari ducks WebAudio while speaking, so keep the music duck gentle.

**Listening**
- `webkitSpeechRecognition` works in Safari tabs (it uses Siri dictation, so Siri/Dictation must be on, and most devices
  need a network connection). It is optional; taps always work.
- It does not work in Home-Screen web apps, so `canListen()` is false when standalone.
- **Known WebKit hang** (2025–2026 reports): after an HTML `<audio>` element has played, `start()` can show "listening"
  but never fire `onresult`, `onerror` or `onend`. Our protections:
  - the game's sound is Web Audio only (no `<audio>` elements)
  - each `listen()` uses a fresh recognizer
  - the 6–7 s timeout always resolves and aborts
  - the mic button stays tappable to try again

**General**
- iPadOS sends a desktop UA; we detect it via `MacIntel` + touch.
- These files use no regex look-behind (a SyntaxError on iOS < 16.4 would kill the script; tested).

Sources: [Apple forum: AVSpeechSynthesisVoice ignores user-selected voices in iOS 26](https://developer.apple.com/forums/thread/804648),
[Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md),
[iOS Safari Web Speech API bug (recognition hang after `<audio>`)](https://www.technetexperts.com/ios-safari-web-speech-api-bug-fix/).

## 6. Input and kid-proofing (`OT.Input`) — built for TAPPING (and dragging)
- **Tap is the primary gesture** (DESIGN §5.2: a tap hands the block to the palm seesaw). Nothing in `OT.Input` waits,
  debounces or swallows a quick tap: `down` and `up` fire synchronously in `pointerdown` / `pointerup`, there is no
  click delay (`touch-action: none` on the canvas, `manipulation` elsewhere), and two quick taps in a row each get their
  own down/up. Tap vs drag (< 24 px, < 0.35 s) is decided by `OT.World.pointerUp`, not here.
- `attach(canvas, {toLogical, down, move, up, cancel, hover?})` returns `detach()` with **`detach.cancel()`** and
  **`detach.isActive()`**. Every handler gets **numbers** `(x, y, ev)` in logical px.
- **Every** `pointermove` of the same finger fires `move` synchronously — no throttling or rAF batching (tested with
  120 moves), so a drag's spring-follow and velocity see each point (60 Hz, 120 Hz on ProMotion). Coalesced sub-frame
  points are not replayed (same world time → zero dt → velocity spikes); `ev.timeStamp` is passed along.
- Pointer capture on the canvas: a drag that crosses the HUD, the speech bubble or leaves the canvas keeps flowing;
  without capture the window listeners deliver the active finger's moves/ups exactly once (tested).
- One active pointer: a second finger never steals a MOVING drag; a swallowed `pointerup` recovers on the next primary
  touch. **Still drag (playtest P1-2):** when the active finger moved < 20 px for 1.5 s (`Input.STILL_PX` /
  `STILL_MS`, e.g. an iPad thumb resting on a block), a new touch, even a second finger, takes over: `cancel()` for the
  old drag (block goes home), then `down()` for the new finger; the old finger's later moves/ups are ignored (tested).
  The world also cancels a drag held still for 6 s and emits `stillDrag`.
- `pointercancel` (canvas or window) / `lostpointercapture` / window `blur` / page hide → `cancel()` **once** (the world
  sends the block home), later moves/ups of that finger are ignored. An `up` whose point cannot be mapped → `cancel()`.
  **main should call `detach.cancel()` on resize / rotation / pause** so a late `up` of the old finger can never arrive
  at a re-laid-out world.
- Targets `button, .screen, #hud, .no-game-input` are ignored on press; touch + mouse fallback; a throwing handler is caught.
- `kidProof()` blocks pinch, double-tap zoom, callout, selection, rubber-band / pull-to-refresh, context menu,
  zoom/refresh keys; the canvas has `touch-action: none` (a drag never scrolls the page).
- `holdButton(el, ms, onDone, onProgress)`: the parent gate (a quick tap does nothing).

## 7. Adding a language
`i18n.js`: `LANGS`, `NAMES[xx]`, `SOUNDS[xx]` + `CLUE_SHORT[xx]` (animal sound phrases), `NUM[xx]`, letters, `WORDS[xx]`,
`WORD_LIST[xx]`, `DOT[xx]`, `STAR[xx]`, `LAYER[xx]` (the block classifier), a complete `STR[xx]` (identical key set —
tested), `CHILD_FALLBACK[xx]`; `voice.js`: `LANG_TAG`, `PREFERRED`. Run the unit test.
