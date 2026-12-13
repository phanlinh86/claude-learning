# Momo's Farm Tower — Voice, language and input

Files: `game/js/i18n.js` (`BT.I18N`), `game/js/voice.js` (`BT.Voice`), `game/js/input.js` (`BT.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 20 000 checks before content.js is rewritten; the content sweep adds
≈ 30 000 more once `BT.ANIMALS` is the farm list). They cover:
- every key in both languages, with identical key sets; every key the game code (main / ui / render / content / world /
  index.html) asks for exists
- every prompt key × every value, with all params filled; `p.sound` with `{animal}`, `{animal, sound: sound id}`,
  `{sound: sound id}` and `{sound: animal id}`
- every name kind × value: name, spoken forms, digits, no-diacritic forms
- every farm animal: name with classifier, bare name, spoken forms with and without diacritics, its sound (as a question
  phrase, as a short reaction, and as an accepted spoken answer); no spoken form is shared by two animals
- `sayStack` / `sayWrong` / `sayTap`: exact lines, plus a sweep over all 11 topics
- **every round and Talk time the real `content.js` makes** (ages 3–7, both languages) once content.js has the farm
  animals, and `BT.ANIMAL_SOUND` = the sound ids i18n knows
- **no old-theme word in either language**: the whole reef (sea, reef, octopus, bubble, pearl, starfish, jellyfish,
  jelly, puffer, bird fish, shell, coral, ocean, wave, current, fish, crab, turtle, whale, seahorse, dolphin, shrimp,
  splash, bloop, float, block; VI biển, san hô, bạch tuộc, bong bóng, ngọc (trai), sao biển, sứa, cá, cá nóc, vỏ sò, cua,
  rùa, tôm, dòng nước, sóng, tõm, khối, nổi) and the older games (cake, koala, Koko, candy, Lulu, jungle, fox …;
  letter-bounded, so "trong" ≠ "ong", "các" ≠ "cá")
- garbage events, never-negative wording, Vietnamese diacritics present
- the EN/VI matcher (incl. "kitten" vs "chicken", "con gà mái" / "con gà" / "gà"), the voice queue and interrupt with a
  fake `speechSynthesis`, the recognizer, the tap/drag input rules and the parent hold gate

The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from Pip's Reef Tower / Koko's Cake Tower.
All wording is new.

## 0. Wording principles (Momo)
- **Momo** is a cheerful little bunny girl (oat-cream fur, straw sun hat, lilac overalls). Her name is written **and
  spoken** "Momo" in both languages. Vietnamese introduces her as "thỏ Momo" ("Mình là thỏ Momo"); the logo is
  "Momo’s / Farm Tower", vi "Thỏ Momo / Xếp Tháp Nông Trại"; title "Momo’s Farm Tower" / "Tháp Nông Trại của Momo".
- **Tapping is the verb.** A tap sends a crate to the **barn hoist** (rope + hook on a trolley), so most prompts have a
  "Tap the …" / "Bé chạm vào …" wording (tested: ≥ 10 prompt keys per language); drag hints ("Let go over the tower!")
  stay for children who drag.
- **Short and concrete**: ≤ 13 words per key (tested), with the key word last ("Find the **red** crate!").
- **Reaction lines are tiny**, so they never cut off the next prompt:
  - A landing is the name plus one sound / praise word: "Red! Plonk!" / "Màu đỏ! Cộp!" (a wooden *cộp*). From the 2nd
    crate on, a plain name (colour, shape, size, farm animal, letter) also counts the tower (DESIGN §6): "Red! Two
    crates tall!" / "Màu đỏ! Tháp cao hai tầng rồi!" (`stack.tall`, ≤ 7 words EN / 9 VI, tested). Numbers, eggs, sums,
    sound, first-letter and small-letter lines never add the height, so two numbers never collide.
  - A wrong crate bonks off: "Clonk! That’s blue. Find red!" / "Tưng! Thùng màu xanh dương. Tìm màu đỏ nhé!"
    (≤ 10 / 13 words; sound asks ≤ 12 / 13).
  - The finished tower is counted once, by `sayTowerDone` (≤ 12 words for 6 crates).
- **Farm vocabulary**:
  - EN: tap / **crate** / **tower** / on top / **hoist** / **golden carrot** / **eggs** / **sunflowers** → **butterflies** /
    **super hop** + **munch** / **farm breeze** / **little robin** / **hens**.
  - VI: chạm / **thùng** (gỗ) / **tháp** / lên trên / **ròng rọc** / **củ cà rốt vàng** / **quả trứng** / **hoa hướng
    dương** → **bươm bướm** / nhảy thật cao + **măm măm** / **gió** (đồng) / **chim cổ đỏ** / **gà mái**.
  - Count tokens on crates are little **eggs**, vi **quả trứng** ("thùng có ba quả trứng"; "trứng" / "cái trứng" /
    "chấm" also accepted). Stars are only the score ("ngôi sao").
- **Classifiers**:
  - A crate is "thùng": "thùng màu đỏ", "thùng có hình ngôi sao", "thùng số năm", "thùng to".
  - Farm animals always take "con" ("con bò", "con gà mái"), colours take "màu", shapes "hình", letters "chữ".
- **Never negative.** A wrong crate bonks off the tower and swings home. Momo says the bonk word, names what bonked,
  then repeats the goal. Maths asks never give the answer away; a sound ask repeats the sound, never the animal.
  - The test bans these words in every non-UI line and every generated line: no / not / wrong / bad / fail /
    incorrect / mistake / oops / fall / crash / broken, and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ /
    ngã / rơi mất. The tower never falls, and Momo never says it might.
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!". Every prompt key has a "Bé ơi /
  nhé! / nào!" wording (tested).
  - Bonk word: **"Tưng!"** (EN "Clonk!" / "Boing!"). Landing: **"Cộp!"** (EN "Plonk!"); animals "Chào bạn nhé!" /
    "Hello, friend!".
  - Praise uses **{child}** ("Bé Mai xây tháp giỏi quá!"). Every `great` / `idle` / `talk.right` / `session.done`
    list has a name variant and a no-name variant. With no name, the no-name variant is used, or "bé" / "friend".
- **3 wordings** for every prompt key, all different (tested).

### Farm animals (`animal` kind) and their sounds
`BT.ANIMAL_SOUND` (content.js) holds **sound ids** (DESIGN §5.1); `p.sound` asks "Who says moo? Find that crate!" /
"Bé ơi, bạn nào kêu ụm bò nhỉ?". After the right crate lands: "The cow! Moo moo!" / "Con bò! Ụm bò!".
| id | EN | VI | sound id → question phrase EN / VI | short sound after a landing | also accepted by the mic |
|---|---|---|---|---|---|
| cow | cow | con bò | moo → says moo / kêu ụm bò | Moo moo! / Ụm bò! | moo cow, moo · bò, bò sữa, chú bò, ụm bò |
| pig | pig | con heo | oink → says oink / kêu ụt ịt | Oink oink! / Ụt ịt! | piggy, piglet, oink · heo, con lợn, lợn, ụt ịt |
| sheep | sheep | con cừu | baa → says baa / kêu be be | Baa baa! / Be be! | lamb, baa · cừu, cừu con, be be |
| duck | duck | con vịt | quack → says quack / kêu cạp cạp | Quack quack! / Cạp cạp! | ducky, duckling, quack · vịt, vịt con, cạp cạp |
| hen | hen | con gà mái | cluck → says cluck / kêu cục tác | Cluck cluck! / Cục tác! | chicken, chick, cluck · gà mái, con gà, gà, cục tác |
| horse | horse | con ngựa | neigh → says neigh / kêu hí hí | Neigh neigh! / Hí hí! | horsey, pony, neigh · ngựa, ngựa con, hí hí |
| goat | goat | con dê | — (never asked by sound) | — | billy goat, baby goat · dê, dê con, chú dê |
| cat | cat | con mèo | meow → says meow / kêu meo meo | Meow meow! / Meo meo! | kitty, kitten, meow · mèo, mèo con, meo meo |

Notes on the animal table:
- **The VI cow sound "ụm bò" contains "bò"**: that is the real nursery onomatopoeia (DESIGN §6), so it is the one
  allowed give-away (the test exempts exactly vi + cow). Every other phrase never names its animal.
- **Sounds as answers**: a child may answer "moo!" / "ụm bò!" / "meo meo!" — the sound words are accepted for their
  animal, with and without diacritics ("ut it", "cap cap", "hi hi").
- **No-diacritic forms** ("con bo", "vit", "ga", "meo", "de") are all accepted. "con" / "chú" alone match nothing.
  VI hen: the name is "con gà mái", but most children say "con gà" / "gà" — both accepted.
- **No sound**: `p.sound` / `talk.sound` for the goat falls back to `p.animals` / `talk.animalsAny`.
  `I18N.sound(lang, x)` / `clue(lang, x)` / `hasSound(x)` take an animal id, a sprite id (`animal_cow`) or a sound id.
  `I18N.SOUND_IDS` = `['moo','oink','baa','quack','cluck','neigh','meow']`.

## 1. API for main.js (exact event fields)
General API:
- `BT.I18N.t(lang, key, params, rng?)`
- `name(lang, kind, value)`, `sound(lang, animalOrSound)`, `clue(lang, animalOrSound)`, `hasSound(x)`, `words(lang, kind, value)`
- `has(lang, key)`, `speech(lang, text)`, `setChild(name)`, `talkWrong(lang, kind, value)`
- `phrase(lang, kind, value, block)`, `wordEntry(lang, id)`

Name kinds: `color, shape, size, animal, number, dots, stars, letter, text, sum, diff, parity, word`.

Tower helpers, all `(lang, ev, rng?)`. They never throw, and never return '' or a raw `{x}`:
- `sayStack(lang, ev)`: ev `{ n, nameKind, nameValue, block?, topic, promptKey, params }`. `n` (tower height) is
  spoken for plain names from n ≥ 2 ("Red! Two crates tall!").
- `sayTowerDone(lang, n)`: "One, two, three, four! We reached the golden carrot!" / "Một, hai, ba, bốn! Tới củ cà rốt
  vàng rồi!". Takes `n` or `{n}`; with no n it says `t('towerDone')`.
- `sayWrong(lang, ev)`: ev `{ nameKind, nameValue, want:{kind, value}, block?, topic, promptKey, params, streak }`.
- `sayTap(lang, ev)`: ev `{ nameKind, nameValue, block? }` (also used for `grab` and the tap that sends a crate).
- `sayCount(lang, i)` = `t('count.' + i)` ("One!" … "Twelve!"), used for the sunflower count.
- Aliases: `sayFound` / `sayGo` / `sayCorrect` = `sayStack`, `sayGrab` / `sayFlip` = `sayTap`, `sayMismatch` = `sayWrong`.

### Event keys (EN + VI) and aliases kept for older code
| key | EN [0] | VI [0] | alias (same text) |
|---|---|---|---|
| `hook` (**new**, optional) | Up it goes! | Kéo lên nào! | — speak only on the FIRST hoist of a session |
| `carrot` | Hop! The golden carrot is on top! | Nhảy tót! Cà rốt vàng lên đỉnh rồi! | `monkey` |
| `flowers` | Sunflowers! Let’s count them! | Hoa hướng dương nè! Mình cùng đếm nhé! | `candles` |
| `blow` (super hop + munch) | Super hop! Munch munch… yummy! | Nhảy thật cao nào! Măm măm… ngon quá! | — |
| `flowersOut` | Look! The sunflowers turn into butterflies! | Nhìn kìa! Hoa hóa thành bươm bướm! | `candlesOut` |
| `sprinkles` (hens) | Look, the hens say hooray! | Nhìn kìa, các bạn gà mái vui quá! | `bloom` |
| `clear` | Bye-bye, tower! Hop, hop, away! | Tạm biệt tháp! Các thùng nhảy đi nào! | — |
| `surprise.bird` | Look! A little robin is coming! | Nhìn kìa! Bạn chim cổ đỏ bay tới! | `surprise.butterfly` |
| `bird` | A robin on our tower! Tap it! | Chim cổ đỏ đậu trên tháp! Bé chạm thử nhé! | `butterfly.land` |
| `bird.tap` | Tweet tweet! Bye-bye, little robin! | Chíp chíp! Tạm biệt chim cổ đỏ! | `butterfly.tap` |
| `surprise.breeze` | A farm breeze is coming! | Có gió đồng thổi tới đó! | — |
| `gust` | Whoa, a breeze! I’ve got it! | Ui, gió mạnh quá! Momo giữ tháp nè! | — |
| `ui.tapMomo` | Tap Momo to hear it again | Chạm vào Momo để nghe lại nhé | `ui.tapLulu` |
| `stack.tall` | {it}! {tall} crates tall! | {it}! Tháp cao {tall} tầng rồi! | — (used inside `sayStack`) |

Key set: identical to Pip's Reef Tower **plus one new key, `hook`**; no key was removed. main.js needs no change
unless it wants the optional first-hoist line (`world` event `hook` → `t('hook')` once per session, not protected,
never over a prompt).

### 1.0 World event → line
World events already carry `nameKind` / `nameValue` (DESIGN §5.2). main adds `topic`, `promptKey` and `params` of the
current ask, and optionally `block` (the piece's block). With `block`, content's `word` / `initial` are used.

| world event | line |
|---|---|
| `level` | `t('ui.chapter', {n}) + '. ' + t('topic.' + topic)`, then `t('weather.' + level)`: 0 "Good morning, farm!", 1 "Sunny noon on the farm!", 2 "The sun is going down — so pretty!", 3 "Good night, stars! Let’s build one more!" (vi "Chào buổi sáng, nông trại ơi!", "Buổi trưa nắng vàng trên nông trại!", "Mặt trời sắp lặn rồi, đẹp quá!", "Chào các vì sao! Mình xếp thêm một tháp nhé!") |
| `round` (+ `surprise`) | `t('surprise.breeze')` / `t('surprise.bird')` |
| `deal` (round start) | `t('deal')` "Let’s build a tower up to the golden carrot!" (only on the first deal of a round) |
| `ask` | `t(promptKey, params)` (protected prompt) |
| `grab` / `tapPiece` | `sayTap(lang, ev)` (short, never interrupts the prompt) |
| `hook` (first of the session only) | optional `t('hook')` "Up it goes!" |
| `miss` | `t('miss')` "Tap the crate to hoist it up!" (rate-limited) |
| `stillDrag` | `t('stillDrag')` "Let go over the tower!" |
| `stack` | `sayStack(lang, ev)`; on the LAST crate, say `sayTowerDone(lang, n)` instead |
| `wrong` | `sayWrong(lang, ev)`; after 2 misses `hint` follows → `t('hint')` |
| `idle` | `t('idle') + ' ' + prompt` |
| `pokeMomo` | repeat the prompt (`ui.tapMomo` is the bubble hint) |
| `gust` | `t('gust')` |
| `bird` / `birdTap` | `t('bird')` / `t('bird.tap')` |
| `towerDone {n}` | `sayTowerDone(lang, n)` (interrupt) |
| `carrot` | `t('carrot')` when Momo is quiet |
| `count {i}` | optional `t('flowers')` once before i = 1, then `sayCount(lang, i)` per sunflower (or chimes only) |
| `superHop` / `munch` | `t('blow')` "Super hop! Munch munch… yummy!" |
| `flowersOut` / `sprinkles` | optional `t('flowersOut')` / `t('sprinkles')` |
| `roundDone` | star chime only; `t('great')` is available |
| `clearBlock` | optional `t('clear')` once |
| `talk` / `talkAsk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, kind, value)` |
| `sessionDone` | `t('party')` "Sunflower party time!", then `t('session.done', {stars})` |

UI keys: every `ui.*` key, including `ui.volume`, `ui.chapter`, `ui.welcome` ("Hi! I am Momo the little bunny. Let’s
build a farm tower!" / "Chào bé! Mình là thỏ Momo. Mình cùng xếp tháp nông trại nhé!"), `ui.listening`, `ui.tapOrSay`,
`ui.micDenied`, `ui.micUnsupported`, `ui.holdForParents`, `ui.voice` ("Momo’s voice" / "Giọng của Momo"), `ui.tapMomo`
and `ui.dragHint` ("Tap a crate to hoist it up to the tower").

### 1.1 Prompt keys and params (each has 3 wordings; a missing param falls back to `p.any`)
| key | params | example EN / VI |
|---|---|---|
| `p.colors` | `{color}` | Find the red crate! · Bé ơi, tìm thùng màu đỏ nhé! |
| `p.shapes` | `{shape}` | Put the star crate on top! · Bé ơi, đặt thùng có hình ngôi sao lên trên nhé! |
| `p.countUp` | `{n}` | Count up! Crate number 2! · Đếm lên nào! Bé tìm thùng số 3 nhé! (every wording says count) |
| `p.count` | `{n}` | Find the crate with 3 eggs! (1 → "1 egg") · Bé tìm thùng có 3 quả trứng nhé! |
| `p.animals` | `{animal}` | Find the cow crate! · Bé ơi, tìm thùng có con cừu nhé! |
| `p.sound` | `{animal, sound: sound id}` (either is enough) | Who says moo? Find that crate! · Bé ơi, bạn nào kêu ụm bò nhỉ? |
| `p.size` | `{size}` | Find the big crate! · Bé ơi, tìm thùng nhỏ nhé! |
| `p.letters` | `{letter}` | Find the letter B! · Bé ơi, tìm thùng chữ B nhé! (TTS "chữ bờ") |
| `p.lower` | `{letter}` (capital) | Big letter B! Find its small letter! |
| `p.initial` | `{letter}` | Which one starts with the letter C? Tap it! · Bạn nào bắt đầu bằng chữ B? Bé chạm nhé! |
| `p.add` / `p.sub` | `{a, b}` (+ `op` '−') / `{text}` / `{expr}` | What is 2 + 3? Tap the answer! |
| `p.oddeven` | `{parity}` | Find an odd number! · Bé ơi, tìm số chẵn nhé! |

### 1.2 What Momo says when a crate lands / bonks off (short on purpose)
| topic | stack | wrong |
|---|---|---|
| colors | Red! Plonk! · (n ≥ 2) Red! Two crates tall! / Màu đỏ! Tháp cao hai tầng rồi! | Clonk! That’s blue. Find red! / Tưng! Thùng màu xanh dương. Tìm màu đỏ nhé! |
| shapes | Star! Yes! / Hình trái tim! Tháp cao ba tầng rồi! | Clonk! That’s an oval. Find the star! |
| count (eggs) | Three eggs! Plonk! / Ba quả trứng! Cộp! | Clonk! That’s two eggs. Find three eggs! / Tưng! Hai quả trứng. Tìm ba quả trứng nhé! |
| count-up | Three! Plonk! / Số ba! Cộp! | Clonk! That’s three. Find number two! |
| animals | Cow! Hello, friend! / Con bò! Chào bạn nhé! · Goat! Two crates tall! | Clonk! That’s the pig. Find the cow! / Tưng! Con heo. Tìm con ngựa nhé! |
| sound (`p.sound`) | The cow! Moo moo! / Con cừu! Be be! | Clonk! That’s the goat. Who says moo? / Tưng! Con dê. Bạn nào kêu meo meo nhỉ? |
| size | Big crate! Plonk! / Thùng nhỏ! Cộp! | Clonk! That’s the small one. Find the big one! / Tưng! Thùng nhỏ. Tìm thùng to nhé! |
| letters | Letter B! Plonk! (TTS "letter bee") / Chữ B! Cộp! | Clonk! That’s letter C. Find letter B! |
| lower | Small b! Plonk! / Chữ b thường! Cộp! | Clonk! That’s small d. Find small b! |
| initial | D is for duck! / Chữ M, mèo! | Clonk! S is for sheep. Find letter C! / Tưng! Dê, chữ D. Tìm chữ T nhé! |
| add / sub | 2 + 3 is five! / 7 − 3 bằng bốn! | Clonk! That’s six. What is 2 + 3? |
| oddeven | Seven is odd! / Tám là số chẵn! | Clonk! Four is even. Find an odd one! |

## 2. How voices are chosen
The voice list is read with `getVoices()` at init, on `voiceschanged`, and every 250 ms for 6 s (iOS fills the list
late). Each voice gets a score:
- the language prefix must match
- exact `en-US`/`vi-VN`: +6
- preferred names: en Samantha, Nicky, Karen, Ava…, Google US English, Microsoft Aria/Jenny; vi **Linh**, Google Tiếng
  Việt, Microsoft HoaiMy/An
- Enhanced/Premium/Natural: +12; Google off iOS: +8; local: +3
- Apple novelty voices (Fred, Albert, Bubbles, Zarvox, Eddy, Flo, Grandma…): −60

**Utterances**: **rate 0.9, pitch 1.2** (`BT.Voice.RATE` / `PITCH`). That makes Momo, a little bunny girl, young and bright. Above ≈ 1.3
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

Every line is logged (`Voice.log`, `BT.debug.voiceLog`), also when muted.

## 3. Vietnamese letter names (kindergarten phonics, "đọc theo âm")
a · ă→**á** · â→**ớ** · b→**bờ** · c→**cờ** · d→**dờ** · đ→**đờ** · e · ê · g→**gờ** · h→**hờ** · i · k→**ca** · l→**lờ** ·
m→**mờ** · n→**nờ** · o · ô · ơ · p→**pờ** · q→**quờ** · r→**rờ** · s→**sờ** · t→**tờ** · u · ư · v→**vờ** · x→**xờ** · y→**i dài**.
The screen shows the letter ("chữ B") and the voice says the phonics name. The mic also accepts alphabet names (bê, xê…).

`initial` words: content.js owns the live list (`BT.WORDS`, farm animals). i18n has the same default:
- en: cow C, pig P, sheep S, duck D, hen H, horse H, goat G, cat C (cow/cat and hen/horse share an initial, so
  content.js keeps the initials unique inside one choice set)
- vi: bò B, heo H, cừu C, vịt V, gà G, dê D, mèo M — all different. **ngựa is left out**: it starts with the digraph
  "ng" (phonics "ngờ"), so "N is for ngựa" would teach the wrong sound. content.js should leave the horse out of the vi
  first-letter words too. `name('vi', 'word', 'horse')` still says "ngựa".

`name(lang, 'word', x)` works with **any** id content uses: a word, an `id`, a `sprite`, an animal id, a word from the
other language (mapped through the shared id), or an `[{id, en, vi}]` list. An unknown id is shown readable
("carrot_cloud" → "carrot cloud").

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
- `dots` choices accept "three eggs" / "three dots" / "three spots" / "ba quả trứng" / "ba trứng" / "ba cái trứng" /
  "ba chấm" / "ba hạt" and plain numbers.

## 5. iOS / Safari notes (re-checked 14 Nov 2026 for iOS 18 / 26 Safari and the Safari 27 notes)
**Speaking**
- `speechSynthesis` works in Safari tabs and Home-Screen web apps on iOS 17, 18 and 26.
- **iOS 26 regression**: the system ignores the voice the user picked in Settings for synthesized speech
  (`AVSpeechSynthesisVoice`, Apple forum thread 804648). We always set `utterance.voice` by name from `getVoices()`,
  so Momo's voice does not depend on that setting.
- **Safari 27 release notes**: Safari fixed a bug where `speechSynthesis.cancel()` also removed utterances queued by
  later `speak()` calls. Older Safari still has the bug, so we keep the 90 ms gap between `cancel()` and the next
  `speak()` on iOS for `interrupt`. Do not remove it.
- Downloaded Enhanced/Premium voices are still mostly missing from `getVoices()` (WebKit bug 290497). Samantha and Linh
  are built in. When `hasVoice('vi') === false`, show `ui.voiceMissing`.
- The first `speak()` must come from a gesture. `unlock()` in the first `touchend`/`click` speaks a silent `' '`, and a
  line refused with `not-allowed` is kept and spoken on the next `unlock()`. A `pointerdown` is not enough on every iOS version,
  so call `unlock()` on `pointerup`/`touchend` (main's first-gesture handler) — a TAP to send a crate ends in exactly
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

## 6. Input and kid-proofing (`BT.Input`) — built for TAPPING (and dragging)
- **Tap is the primary gesture** (DESIGN §5.2: a tap hands the crate to the barn hoist). Nothing in `BT.Input` waits,
  debounces or swallows a quick tap: `down` and `up` fire synchronously in `pointerdown` / `pointerup`, there is no
  click delay (`touch-action: none` on the canvas, `manipulation` elsewhere), and two quick taps in a row each get their
  own down/up. Tap vs drag (< 24 px, < 0.35 s) is decided by `BT.World.pointerUp`, not here.
- `attach(canvas, {toLogical, down, move, up, cancel, hover?})` returns `detach()` with **`detach.cancel()`** and
  **`detach.isActive()`**. Every handler gets **numbers** `(x, y, ev)` in logical px.
- **Every** `pointermove` of the same finger fires `move` synchronously — no throttling or rAF batching (tested with
  120 moves), so a drag's spring-follow and velocity see each point (60 Hz, 120 Hz on ProMotion). Coalesced sub-frame
  points are not replayed (same world time → zero dt → velocity spikes); `ev.timeStamp` is passed along.
- Pointer capture on the canvas: a drag that crosses the HUD, the speech bubble or leaves the canvas keeps flowing;
  without capture the window listeners deliver the active finger's moves/ups exactly once (tested).
- One active pointer: a second finger never steals a MOVING drag; a swallowed `pointerup` recovers on the next primary
  touch. **Still drag (playtest P1-2):** when the active finger moved < 20 px for 1.5 s (`Input.STILL_PX` /
  `STILL_MS`, e.g. an iPad thumb resting on a crate), a new touch, even a second finger, takes over: `cancel()` for the
  old drag (crate goes home), then `down()` for the new finger; the old finger's later moves/ups are ignored (tested).
  The world also cancels a drag held still for 6 s and emits `stillDrag`.
- `pointercancel` (canvas or window) / `lostpointercapture` / window `blur` / page hide → `cancel()` **once** (the world
  sends the crate home), later moves/ups of that finger are ignored. An `up` whose point cannot be mapped → `cancel()`.
  **main should call `detach.cancel()` on resize / rotation / pause** so a late `up` of the old finger can never arrive
  at a re-laid-out world.
- Targets `button, .screen, #hud, .no-game-input` are ignored on press; touch + mouse fallback; a throwing handler is caught.
- `kidProof()` blocks pinch, double-tap zoom, callout, selection, rubber-band / pull-to-refresh, context menu,
  zoom/refresh keys; the canvas has `touch-action: none` (a drag never scrolls the page).
- `holdButton(el, ms, onDone, onProgress)`: the parent gate (a quick tap does nothing).

## 7. Adding a language
`i18n.js`: `LANGS`, `NAMES[xx]`, `SOUNDS[xx]` + `CLUE_SHORT[xx]` (animal sound phrases), `NUM[xx]`, letters, `WORDS[xx]`,
`WORD_LIST[xx]`, `DOT[xx]`, `STAR[xx]`, `LAYER[xx]` (the crate classifier), a complete `STR[xx]` (identical key set —
tested), `CHILD_FALLBACK[xx]`; `voice.js`: `LANG_TAG`, `PREFERRED`. Run the unit test.
