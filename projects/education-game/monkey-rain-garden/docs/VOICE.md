# Toto's Rainy Garden Puzzle — Voice, language and input

Files: `game/js/i18n.js` (`RG.I18N`), `game/js/voice.js` (`RG.Voice`), `game/js/input.js` (`RG.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 54 000 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` / `talk.*` / `topic.*` / `weather.*` / `surprise.*` key that `index.html` /
`ui.js` / `main.js` use, 3 wordings per instruction and reaction, Vietnamese lines carry diacritics, every prompt × colour /
shape / size × object / animal / n 1–12 (bananas and dots, EN plurals), every name kind × value (DESIGN §0.6 names exactly),
`piecePhrase` for every piece kind, no `màu màu`, no unfilled `{param}`, no "a orange", a negative-word ban, **no old-theme
words**: neither Pom's Puzzle Town (elephant, trumpet, town, seasons, balloon, pigeon …) nor **Mit's Treasure Map**
(`PIRATE_THEME`: pirate, treasure, map, sea, ship, island, water, floating, scroll, parchment, coin, chest, Arf, puppy,
parrot, dolphin … / cướp biển, kho báu, bản đồ, biển, đảo, thuyền, trôi, vớt, rương, đồng xu, Gâu, cún, con vẹt, cua …) in any
string, name table, spoken form, initial word list or source file; the helper's name rule (below); `words()` (digits +
no-diacritic forms) matched back by the matcher, exact pickup / tap / placed / wrong / count-run lines plus a sweep of every
piece × topic × wanted answer, every Talk choice kind (`choiceWords`, `talkWrong`, spoken answer → right choice), speech text,
the drag input layer (fake DOM: a 60-move drag, capture, extra fingers, cancel), parent hold gate, voice queue / interrupt /
unlock / volume / test speed with a fake `speechSynthesis`, recognizer. **When the jigsaw `content.js` exists** (it does) the
test renders every `promptKey` / Talk key + params, the pickup line of every piece, the placed line of every target and the
wrong line of every other piece that `makeRound` / `makeTalk` produce for ages 3–7 in EN + VI.
The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from the sister games; the wording is new.

## 0. Wording principles (Toto)
- **Toto** is a small, round, chubby garden monkey in a cream rain hat. It is a rainy-ish day in his back garden; his
  watercolour paintings are on the easel and the wind blew the pieces onto the washing line. EN **"Toto"** everywhere; VI
  **"Khỉ Toto" only in the titles** (`ui.title`, `ui.logo1` — tested) and plain **"Toto"** in every line (tested: no "Khỉ
  Toto" in a line; the welcome says "Mình là Toto, chú khỉ nhỏ trong vườn."). Title "Toto’s Rainy Garden Puzzle" / "Khỉ Toto
  Ghép Tranh Vườn Mưa"; logo lines "Toto’s" / "Rainy Garden Puzzle", "Khỉ Toto" / "Ghép Tranh Vườn Mưa". Greeting "Hi!" /
  "Chào bé!", monkey call **"Ooh-ooh-aah!" / "Khẹc khẹc!"** (every `ooh` variant starts with it — tested).
- **TTS of the name — decision**: EN voices read "Toto" as /ˈtoʊtoʊ/ → kept. The VI voice (Linh) reads the Latin "to" with
  the open vowel /tɔ/ or spells it → `speech('vi')` sends **"Tô Tô"** (display text stays "Toto"; tested). "Ooh-ooh-aah!" goes
  to EN TTS as "Ooh, ooh, aah!" (some voices run hyphenated words together). "Khẹc khẹc!" is an everyday VI word.
- **Puzzle vocabulary**: piece / find / fits / Click! / Hooray! — vi **mảnh ghép / tìm / vừa khít / Cạch! / Hoan hô!**;
  shadow "cái bóng"; picture / painting "bức tranh" / "tranh khu vườn"; washing line **"dây phơi"** (pieces hang on it: "treo
  trên dây phơi", take off "gỡ"); page turn "lật trang"; garden "khu vườn" / "vườn"; flower "bông hoa"; sunflower "hướng dương";
  snail **"ốc sên"**; frog "ếch".
- **Things with classifiers** (DESIGN §0.2 / §0.6): can "bình tưới" (EN "watering can"), boot "chiếc ủng" ("boot"), umbrella
  "chiếc ô", pot "chậu hoa" ("flower pot"), barrow "xe cút kít" ("wheelbarrow"), spade "cái xẻng", birdhouse "nhà chim", kite
  "con diều"; animals "con bọ rùa / con bướm / con ong / con chim / con thỏ / con nhím / con vịt / con sóc" (EN ladybird,
  butterfly, bee, bird, rabbit, hedgehog, duck, squirrel); bananas **"quả chuối"** (also when counting aloud: "Một, hai, ba quả
  chuối!"); dots "chấm"; shapes "hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục".
- **`bananas` replaces `bunch`** (the old balloon bunch). The kind `'bunch'` is still accepted everywhere (name, words,
  piecePhrase, count run, wrong, talkWrong) and says banana wording. Content gives banana pieces `nameKind 'bananas'` — handled
  like `'number'`.
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("mảnh ghép {color}"
  → "mảnh ghép màu đỏ", "bình tưới màu đỏ") and **never write "màu {color}"** (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong drop names what was dropped, then the goal ("That’s the blue boot. Let’s find the red one!" /
  "Đây là chiếc ủng màu xanh dương. Mình tìm mảnh màu đỏ nhé!"). The near miss is not a mistake ("It goes here — look at the
  shadow!"). Maths never gives the answer away. Tested word ban: no / not / wrong / bad / fail / mistake / oops / fall /
  sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ / ngã / không phải / nhầm.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".
  `ask(…, {next:true})` drops a leading "Bé ơi," after **every** VI prefix ("Thêm một mảnh nữa nhé! Bé tìm …", "Giờ thì bé tìm
  mảnh ghép màu đỏ nhé!"), and never puts a prefix ending in "nhé!" / "nào!" before a prompt that already says that particle.
- **Initials (age 6–7)**: EN ladybird L, butterfly B, bee B, bird B, rabbit R, hedgehog H, duck D, squirrel S; VI words without
  classifier: bọ rùa B, bướm B, ong O, chim C, thỏ T, nhím N, vịt V, sóc S (tested). content.js picks distinct initials per
  round (several animals share B — fine, content picks one of them). EN speech: "B is for bee!" → "bee is for bee!".

## 1. API (`RG.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).
`e` = the world event **plus** `{ topic: world.topic, params: <current step's params>, promptKey: <current step's key>,
thing: <the piece's thing> }` (the world events already carry `thing` for pickup / tapPiece / placed; for `wrong` add the
dropped piece's thing if it is missing).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'bee'}`, `{obj:'boot'}`, `{n:3, kind:'bananas'|'dots'}`; `{thing:{…}}` → its piece phrase; `{kind,value}` / `{nameKind,nameValue}` objects are named |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Find the red piece!" / "Now, where is the bee?" / "Giờ thì bé tìm …" |
| `sayPickup(lang, e, rng?)` | `pickup` → "The red watering can!", "The triangle!" (shapes5 "The blue star!"), "Three bananas!", "Five dots!", "The ladybird!", "The big boot!", "Letter B!", "Small b!", "Five!" · vi "Bình tưới màu đỏ!", "Ngôi sao màu xanh dương!", "Ba quả chuối!", "Con bọ rùa!", "Xe cút kít nhỏ!", "Chữ B!" |
| `sayTap(lang, e, rng?)` | `tapPiece` → "The red boot!" / "Look, the red boot!" / "This is the red boot!" (vi "Nhìn nè, …", "Đây là … nè!") |
| `sayPlaced(lang, e, rng?)` | `placed` → "Click! The red watering can fits!" / "Cạch! Bình tưới màu đỏ vừa khít rồi!"; **`e.named`** (Toto said the piece's name at pickup < 8 s ago) → `placed.any` "Click! It fits!" / "Cạch! Vừa khít rồi!"; **bananas / dots → the count run** "One, two, three bananas!" / "Một, hai, ba quả chuối!"; add/sub "Five! 2 + 3 is five!"; oddeven "Seven is odd!"; initial "B is for bee!" / "Chữ T, thỏ!"; letters "Click! Letter B!" |
| `sayWrong(lang, e, rng?)` | `wrong` → colours "That’s the blue boot. Let’s find the red one!"; shapes "That’s the circle. Let’s find the triangle!"; shapes5 "That’s the red star. Let’s find the blue star!"; size "That’s the small boot. Let’s find the big one!" (vi "… Mình tìm chiếc ủng to nhé!"); animals "That’s the bee. Let’s find the butterfly!" (vi "Đây là con vịt. Mình tìm con sóc nhé!"); count "That one has four bananas. Let’s find three bananas!"; letters "That’s letter D. Let’s find letter B!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "Duck starts with D! Let’s look again!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountRun(lang, n, kind?)` | "One, two, three bananas!" / "Một, hai, ba quả chuối!"; n = 1 "One banana!"; kind `'bananas'` (default, `'bunch'` = alias) / `'dots'` / a thing |
| `sayCountDone(lang, n, kind?, rng?)` | "Three bananas! Hooray!" / "Ba chấm! Hoan hô!" (optional) |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | missed Talk answer: "It is blue! Good try!", "It is an oval! Good try!", "It is the squirrel! Good try!", "It is the big one! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing}` — pass as `Voice.listen({choices:[{id, words}]})` |
| `piecePhrase(lang, thing, {art, color, size, bare})` | "the red watering can", "the triangle" (colour only with `color:true`), "three bananas", "five dots", "the ladybird", "the big boot", "an orange umbrella" (`art:'a'`), "letter B", "small b", "number five" / "bình tưới màu đỏ", "hình tam giác", "ba quả chuối", "con bọ rùa", "chiếc ủng to", "chữ b thường", "số năm" |
| `phrase(lang, thing \| choice \| {nameKind, nameValue})` | the same for anything (ui.js aria labels) |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, obj ({size}), animal ({size}), word, number, dots, bananas, bunch (= bananas), letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers) |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "B is for", "starts with D", "Big B / small b"), + − =, " — " → ", ", "…" → ".", "Ooh-ooh-aah" → "Ooh, ooh, aah", vi "chữ B" → "chữ bờ", vi "Toto" → "Tô Tô" |
| `initialOf(lang, animal)` | `{word, first}` ("vịt", "V"; "bọ rùa", "B"; "ong", "O") |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS, OBJECTS, SHAPES, COLORS, PIECE_KINDS, NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

### 1.1 World event → line (DESIGN §0.3 / §5.2) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *feedback interrupts* unless the prompt is still protected (the
guard in `speakPrompt` lasts until the prompt has actually been spoken: from its `onStart` **600 ms + 95 ms × chars**);
*the wrong / near-miss line is protected the same way* (the next pickup only plips); *round-done praise and hints queue*;
*the count run queues* (never cut); *skip a new praise if one started < 1.2 s ago*; speech is log-only for `speed > 1`
(`Voice.setSpeed(n)`, also read from `?speed=` by `Voice.init`).

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` (0 "A sunny garden!", 1 "A breezy day — whoosh!", 2 "Pitter-patter, rain!", 3 "Look, a rainbow!") | interrupt (new chapter), weather queued |
| `round {round, surprise}` | `t('enter')` in the bubble ("The pieces are on the washing line!" / "Các mảnh ghép đang treo trên dây phơi nè!"), not spoken — the prompt follows | — |
| `boardIn {x, y}` / `wave {}` / `pieceLand {id, x, y}` | — (easel slide, line "zip", a peg "clip" per piece) | |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first && step > 0})` — bubble + voice; remember it for `pokeToto` / `idle` | **protected prompt** (`priority: true`) |
| `pickup {id, thing, x, y}` | `sayPickup(lang, e)` — the piece's name ("The red watering can!") | interrupt, but never over a protected prompt (then skip: the peg pop + rope twang is enough); skip if the same piece was named < 2 s ago; **skip while a correction line (wrong / near miss / hint / assist) is playing — from its real start for max(2.5 s, its length)** (playtest: those lines were cut by the next pickup name); `placed` may still interrupt |
| `tapPiece {id, thing}` | `sayTap(lang, e)` | interrupt (not over a protected prompt) |
| `placed {id, slot, thing, x, y, count?}` | `sayPlaced(lang, e + {named})` (bananas / dots: the count run "One, two, three bananas!" — light the bananas one by one with the words) | interrupt (feedback) |
| `stepDone {step, last}` | — (the next `ask` follows with the `next` wording; the placed line is the praise) | |
| `nearMiss {id, slot}` | `t('nearMiss')` ("It goes here — look at the shadow!") | interrupt unless protected (then queue); then **protected** |
| `wrong {id, got, want, streak, x, y}` | `sayWrong(lang, e)`; at most one wrong line per 1.5 s; after the 2nd miss the hint follows | interrupt unless protected (then queue); then **protected** |
| `peg {id, x, y}` / `home {id}` | — (peg "clip": the piece is back on the line, not a mistake) | |
| `drip {x, y}` | — (rain "plink") | |
| `soft {}` | — (pat sound + tiny board jiggle) | |
| `hint {id, slot}` / `assist {}` | `t('hint')` ("Toto will help! This one goes here!") | **queue** |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` (≤ 4 times, then pause) | queue |
| `pokeToto` | repeat the current prompt (> 3 s after it was asked, not while Toto is still saying it) | interrupt |
| `roundDone {round, stars, misses}` | bubble only: `t('alive')` ("The picture is done — look, it moves!"); spoken: ONE line, `t('great')` (0 misses, with the child's name) or `t('praise')` | **queue**; skip a praise < 1.2 s after the previous |
| `ooh {}` | `t('ooh')` ("Ooh-ooh-aah!" / "Khẹc khẹc!") — only if nothing is speaking (the synth monkey call carries it) | queue, low priority |
| `poof {id, x, y}` | — (sparkle pop of a leftover distractor) | |
| `boardOut {}` (the page turns) | bubble `t('rollup')` ("Turn the page!" / "Lật trang nào!"); speak it only if nothing is speaking | queue, low priority |
| `plant {i, x, y}` (the seed lands, a flower grows) | **new key** `t('plant')` ("A new flower for the garden!" / "Một bông hoa mới cho khu vườn!") — bubble always; speak only if nothing is speaking (the next round's prompt must win) | queue, low priority |
| `snail {}` / `snailTap {}` | `t('surprise.snail')` ("A little snail! Slowly, slowly…" / "Một bạn ốc sên nhỏ! Chầm chậm, chầm chậm…") / `t('snail.tap')` ("Peekaboo! The snail hid in its shell!" / "Ú òa! Ốc sên trốn vào vỏ rồi!") | queue / interrupt (tap feedback), never over a protected prompt |
| `bubbles {}` / `bubblePop {x, y}` | `t('surprise.bubbles')` ("A little frog is blowing bubbles!" / "Bạn ếch nhỏ đang thổi bong bóng!") / `t('bubble.pop')` (at most one pop line per 2 s) | same |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` ("What colour is this boot?", "How many bananas?", "Who is this?"); mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | interrupt; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` (heard: the next chapter waits `levelDoneTime`) | queue |
| `sessionDone {stars, pictures}` | bubble `t('party')` ("Look at all our garden pictures!"); `doneTitle` = `t('session.done', {stars})` | — |
| `bloomWave {i, x, y}` | — (a chime per flower; no words — DESIGN §0.3) | |
| `bloomOpen {x, y}` (the giant sunflower opens) | `t('bloom')` ("Look at our garden — it’s blooming!" / "Nhìn khu vườn của mình kìa — hoa nở rồi!"), then `t('session.done', {stars})` ("What a lovely garden day! 12 stars! Hooray!") | interrupt, then queue |

### 1.2 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice ("Toto’s voice" / "Giọng của
  Toto"), mic, done, stars, chapter {n}, allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing,
  tapOrSay, listening ("Toto is listening…" / "Toto đang nghe…"), tapToto, tapHint ("Drag a piece into its shadow"), skip,
  gallery ("Our garden pictures" / "Tranh khu vườn của bé"), langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colour Pieces" / "Mảnh ghép sắc màu", shapes "Shape Puzzles" / "Ghép hình khối",
  size "Big and Small" / "To và nhỏ", count "Let’s Count" / "Cùng đếm nào", animals "Garden Animals" / "Bạn nhỏ trong vườn",
  letters "Letter Puzzles" / "Ghép chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3** (moods sunny, breezy, rain, rainbow): "A sunny garden!", "A breezy day — whoosh!", "Pitter-patter, rain!",
  "Look, a rainbow!" / "Khu vườn nắng đẹp quá!", "Gió thổi vù vù!", "Mưa rơi tí tách!", "Nhìn kìa, cầu vồng!".
- **Prompts** (3 wordings; required params → else the fallback) — exactly what content.js sends: `p.colors {color}`
  ("Find the red piece!" / "Bé ơi, tìm mảnh ghép màu đỏ nhé!"), `p.shapes {shape}`, `p.shapes5 {shape, color}` (→ `p.shapes`),
  `p.size {size, obj}` ("Find the big boot!" / "Bé ơi, tìm chiếc ủng to nhé!"; → `p.sizeAny {size}`), `p.animals {animal}`
  ("Where is the ladybird?" / "Con bọ rùa đâu rồi nhỉ?"), `p.count {n, kind 'bananas'|'dots'}` ("Find the piece with three
  bananas!" / "Bé ơi, tìm mảnh có ba quả chuối nhé!" / "… with seven dots!"), `p.letters {letter}`, `p.lower {letter, small}`,
  `p.initial {letter, animal}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`; `p.any`; `p.next`.
- **Lines**: `pickup {thing}`, `tap {thing}`, `placed {thing}`, `placed.label {label}`, `placed.parity {num, parity}`,
  `placed.initial {letter, word}`, `placed.sum {expr, ans}`, `placed.any`, `countDone {n}`, `nearMiss`, `wrong.thing {got,
  want}`, `wrong.count {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`, `wrong.initial {word, first}`,
  `wrong.any`, `stepDone`, `alive`, `ooh`, `enter`, `rollup` (= the page turn), **`plant`** (new), `bloom`, `surprise.snail`,
  `snail.tap`, `surprise.bubbles`, `bubble.pop`, `hint`, `idle`, `praise`, `great {child}`, `party`, `session.done {stars}`,
  `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors {obj}` "What colour
  is this boot?" / "Chiếc ủng này màu gì nhỉ?" (never says the colour; → `talk.colorsAny`), `talk.colorsWhich {color}`;
  `talk.shapes {shape}` (→ `talk.shapesAny`), `talk.shapes5 {shape, color}`; `talk.size {size, obj}` "Which wheelbarrow is
  big?" (→ `talk.sizeOne` → `talk.sizeAny`); `talk.count {n, kind}` "How many bananas?" / "Có mấy quả chuối nào?" (never says
  n); `talk.animals {animal}` "Where is the rabbit?" (without `{animal}` → "Who is this?"), `talk.animalsWho`;
  `talk.letters`, `talk.lower`, `talk.initial {word|animal}`, `talk.add / talk.sub {a, b}` (→ `talk.calc`), `talk.oddeven`;
  `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`.
- **Changes vs the Treasure Map fork** (for main.js): keys kept with new wording — `ooh`, `weather.0..3`, `surprise.snail`,
  `snail.tap`, `surprise.bubbles`, `bubble.pop`, `enter`, `rollup` (now the page turn), `bloom`, `session.done`, `party`,
  `ui.logo1/2`; **one key added: `plant`** (see the table). No key was renamed or removed.

### 1.3 Names (DESIGN §0.2 / §0.6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| obj | watering can (can), boot, umbrella, flower pot (pot), wheelbarrow (barrow), spade, birdhouse, kite (+size "big boot") | bình tưới, chiếc ủng, chiếc ô, chậu hoa, xe cút kít, cái xẻng, nhà chim, con diều (+size "chiếc ủng to") |
| animal | ladybird, butterfly, bee, bird, rabbit, hedgehog, duck, squirrel (+size) | con bọ rùa, con bướm, con ong, con chim, con thỏ, con nhím, con vịt, con sóc (+size "con thỏ nhỏ") |
| word (initial) | as animal (L, B, B, B, R, H, D, S) | bọ rùa B, bướm B, ong O, chim C, thỏ T, nhím N, vịt V, sóc S |
| bananas (= bunch) / dots | one banana, three bananas / one dot, five dots | ba quả chuối / năm chấm |
| size | big, small | to, nhỏ |
| number 0–20, letter, sum, diff, parity | words; letters as written; "two plus three"; odd / even | words; kindergarten phonics (b → bờ, c → cờ, k → ca …); "hai cộng ba"; lẻ / chẵn |

Spoken extras (`words`, always also without diacritics, numbers also as digits): "can", "wellies", "rain boot", "brolly",
"flowerpot", "wheel barrow", "shovel", "bird house", "ladybug", "bumble bee", "robin", "bunny", "duckling" … / "bình",
"ủng", "đôi ủng", "cái ô", "cây dù", "chậu", "cút kít", "xe rùa", "xẻng", "tổ chim", "bươm bướm", "ong mật", "chim sẻ", "thỏ
con", "vịt con" … "bee" vs "bumble bee", "bird" vs "lady bird": the longer form wins, so both resolve right (tested). Never a
bare "ô"; "xanh" alone is ambiguous (no match), "con" alone matches nothing. (Objects and animals are never in the same
Talk choice set, so "nhà chim" / "chim" do not compete.)

## 2. Voice (`RG.Voice`) — the proven engine
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**, `say` resolves `{spoken:false, reason:'speed'}`; `init` reads `?speed=`),
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `RG.debug.voiceLog`, also when muted or at test speed), `spoken(lang, text)`, `RATE` 0.9 /
`PITCH` 1.25, `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null,
transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox …) −60. Lists are read
  at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Toto: **rate 0.9, pitch 1.25** (a small, bouncy little monkey — a touch higher than the sister games' 1.15–1.2; above
  ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese tones).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting; skill "Loud, clear sound"
  rule). TTS loudness itself is the phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s,
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.

## 3. iOS / Safari findings (re-checked 9 Nov 2026, reviewed again 2 Dec 2026 — no change needed in voice.js)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet).
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale"). main.js must call `RG.Voice.unlock()`
  (and `RG.Audio.unlock()`) **synchronously inside the Play button's handler** — not after an `await` / `setTimeout`,
  which leaves the gesture — and again on every later tap (cheap: it only resumes a paused synth after the first time).
- **Mute switch**: `speechSynthesis` plays even with the ring/silent switch on, Web Audio does not unless the session type is
  `'playback'` — so with the switch on the child hears Toto but no sound effects until `Audio.unlock()` has set it.
- **Vietnamese voice "Linh"**: built into iOS/iPadOS (vi-VN), so `getVoices()` lists it even when nothing was downloaded;
  `voice.js` sets `utterance.voice` by name. If a parent wants a better one: **Settings › Accessibility › Spoken Content ›
  Voices › Vietnamese** (download Linh Enhanced if offered). Note the iOS 26 regression: the voice chosen in Spoken Content
  is ignored by web speech and downloaded Enhanced voices are often missing from `getVoices()` — so we never rely on the
  default voice. `hasVoice('vi') === false` (no vi voice at all, e.g. some Android / desktop browsers) → show `ui.voiceMissing`.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled (it
  usually needs a network) and is **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed`
  turns it off for the session. Vietnamese recognition (`vi-VN`) works but returns words often without diacritics or with the
  wrong tone ("mầu đổ") — the matcher compares stripped forms too. Apple's on-device SpeechAnalyzer (iOS 26) is native-only.
  The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- Reported WebKit hang: `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a
  fresh recognizer per `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).
Sources: MDN `AudioSession.type`; W3C Audio Session WD; Apple Developer Forums thread 804648 ("AVSpeechSynthesisVoice ignores
user-selected voices in iOS 26"); WebKit "Safari 26" release notes; Apple support "Hear iPhone speak the screen" (Spoken Content).

## 4. Input (`RG.Input`) — one-finger DRAG
```js
const detach = RG.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y), // press on a tray piece → it lifts at once (pickup)
  move:   (x, y, ev) => world.pointerMove(x, y), // EVERY move of that finger, in order (the spring follows it)
  up:     (x, y, ev) => world.pointerUp(x, y),   // release point → snap / nearMiss / wrong / home; quick tap → tapPiece
  cancel: ()         => world.cancelDrag(),      // pointercancel, blur, hidden, rotation → the piece glides home
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event. Never a point object** (the Dino Nest Sort pitfall: `p => world.pointerDown(p.x, p.y)` grabs nothing). It is
documented in a box at the top of `input.js` and tested. Non-finite points are dropped; an `up` without a mappable point
becomes `cancel()`.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**), every `pointermove` of that finger reaches `move` synchronously and unthrottled (tested: a 60-move
  drag arrives complete and in order, the release point far outside the canvas still reaches `up`), `up` arrives exactly
  once — also when lifted over the HUD / bubble (capture + window fallback, no double delivery).
- **Extra fingers are ignored** (a resting second hand never drops the carried piece). Recovery when the active finger is
  known to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a mouse press replacing a touch, the
  touch-fallback's active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS` (6 s; only checked when another
  finger presses) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.
- Functional QA must drive **real CDP touch events** (a press on a tray piece, ≥ 10 moves to the slot, release) — the bot
  calls `world.pointerDown/Move/Up` directly and proves nothing about fingers.

## 5. Adding a language / a thing
- New object / animal: `OBJECTS` / `ANIMALS`, `NAMES.*.obj|animal|word`, `WORDS.*`, `WORD_LIST`, the lists at the top of
  the test, run the test (it also bans the old Puzzle Town words (`OLD_THEME`) and the Treasure Map pirate words
  (`PIRATE_THEME`) — add the current theme's words to a new ban list when re-theming again).
- New language: `LANGS`, `NAMES[xx]` (all kinds), `ITEMS` / `RUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `WORD_LIST[xx]`, a
  complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`, `piecePhrase` word order;
  `voice.js`: `LANG_TAG`, `PREFERRED`.
