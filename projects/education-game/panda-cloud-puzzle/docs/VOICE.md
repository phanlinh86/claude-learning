# Mumu's Cloud Puzzle — Voice, language and input

Files: `game/js/i18n.js` (`PC.I18N`), `game/js/voice.js` (`PC.Voice`), `game/js/input.js` (`PC.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 56 700 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` / `talk.*` / `topic.*` / `weather.*` / `surprise.*` key that `index.html` /
`ui.js` / `main.js` use, 3 wordings per instruction and reaction, Vietnamese lines carry diacritics, every prompt × colour /
shape / size × object / animal / n 1–12 (raindrops and dots, EN plurals), every name kind × value (DESIGN §C.6 names exactly),
`piecePhrase` for every piece kind, no `màu màu`, no unfilled `{param}`, no "a orange", a negative-word ban, **no old-theme
words** in any string, name table, spoken form, initial word list or source file: **Nana's Hay Wagon farm** (`FARM_EN` /
`FARM_VI`: farm, giraffe, hay, wagon, tractor, pumpkin, egg, barn, windmill, rooster, piglet, pig, chick, chicken, cow, milk,
sheep, hen, horse, pony, goat, churn, wheelbarrow, straw, "Hum-hum", "toot-toot" / nông trại, hươu, rơm, xe chở, máy cày, bí
ngô, trứng, kho thóc, chuồng, cối xay, gà trống, gà con, gà mái, heo, lợn, bò, sữa, cừu (but "cừu mây" = the cloud lamb is
allowed), ngựa, dê, cút kít, "Ư-ừm"), Pom's Puzzle Town (`OLD_THEME`: elephant, trumpet, town, seasons, balloon bunches,
pigeon … — the hot-air balloon tug and "cá voi" are allowed), Mit's Treasure Map (`PIRATE_THEME`: pirate, treasure, map, sea,
ship, water, coin, chest, puppy …) and Toto's Rainy Garden (`GARDEN_THEME`: monkey, washing line, peg, easel, sunflower,
snail, frog, banana, ladybird …). Umbrella, bee, butterfly and turtle are Cloud Land things / animals now, so they left the
older ban lists. Plus the helper's name / gender rule (below); `words()` (digits + no-diacritic forms) matched back by the
matcher, exact pickup / tap / placed / wrong / count-run lines ("The red bucket!", "Cái xô màu đỏ!", "Where is the cat?" /
"Con mèo đâu rồi nhỉ?", "One, two, three raindrops!" / "Một, hai, ba giọt mưa!"), a sweep of every piece × topic × wanted
answer, every Talk choice kind (`choiceWords`, `talkWrong`, spoken answer → right choice), speech text, the drag input layer
(fake DOM), parent hold gate, voice queue / interrupt / unlock / volume / test speed with a fake `speechSynthesis`,
recognizer. The real `content.js` is loaded: every `promptKey` / Talk key + params, the pickup line of every piece, the
placed line of every target and the wrong line of every other piece that `makeRound` / `makeTalk` produce for ages 3–7 in
EN + VI are rendered and checked, and `PC.TOY_WORDS` must equal the i18n initial words.
The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from the sister games; the wording is new.

## 0. Wording principles (Mumu)
- **Mumu** is a small, round, chubby **baby panda — a little girl explorer** in a tan aviator cap with goggles, in Rainbow
  Cloud Land. Her pictures sit in a fluffy cloud frame; the pieces ride **standing in the fluff** of little cloud puffs towed
  by a friendly hot-air balloon. EN **"Mumu"** everywhere; VI **"Gấu Trúc Mumu" only in the titles** (`ui.title`,
  `ui.logo1` — tested) and plain **"Mumu"** in every line (tested). She is a girl: VI never says "anh" or "chú" about her
  (tested); the welcome says "Mình là Mumu, **cô bé gấu trúc** thám hiểm xứ sở mây." Title "Mumu’s Cloud Puzzle" /
  "Gấu Trúc Mumu Ghép Tranh Mây"; logo lines "Mumu’s" / "Cloud Puzzle", "Gấu Trúc Mumu" / "Ghép Tranh Mây". Greeting "Hi!"
  / "Chào bé!".
- **Her happy call**: **"Wheee! Yippee!" / "Hihi, vui quá!"** — every `ooh` variant starts with it (tested); one variant adds
  the child's name ("Wheee! Yippee! Great job, Mai!" / "Hihi, vui quá! Bé Mai giỏi quá!", skipped when no name is set).
- **TTS**: both voices read "Mumu" well as written (EN /ˈmuːmuː/, VI Linh two plain syllables "mu mu") → no rewrite.
  `speech('vi')` sends "Hihi" as "Hi hi" (some voices spell a run-together word); `speech('en')` sends "Baa-baa",
  "Ding-ding", "Yum-yum" as "Baa, baa", "Ding, ding", "Yum, yum". "Wheee! Yippee!", "Whoosh!", "Poof!", "Be be!",
  "Kính coong!", "Vù vù!", "Măm măm!" are read fine as written.
- **Puzzle + Cloud Land vocabulary**: piece / find / fits / Click! / Hooray! — vi **mảnh ghép / tìm / vừa khít / Cạch! / Hoan
  hô!**; shadow "cái bóng"; picture "bức tranh" / "tranh xứ sở mây"; Cloud Land **"xứ sở mây"**; cloud puffs **"cụm mây"**,
  cloud "đám mây" / "mây"; hot-air balloon **"khinh khí cầu"** (EN "the little balloon"; bell "Ding-ding!" / "Kính coong!",
  burner "Whoosh!" / "Vù vù!"); page turn "lật trang"; bamboo **"tre"**, bamboo shoot **"măng tre"**, bamboo patch "bụi tre"
  (never "mầm" — that is a child's name); the giant bamboo shoot wins a **gold star "ngôi sao vàng"** ("Yum-yum!" / "Măm
  măm!"); the walking surprise is a **cloud lamb "chú cừu mây"** ("Baa!" / "Be be!", "lon ton", shakes its fluffy wool "lắc
  bộ lông xù"); the bubbles surprise is a **baby sky whale "cá voi con"** ("Pfoo!" / "Phù phù!").
- **Things with classifiers** (DESIGN §C.2 / §C.6): kite **"con diều"**, umbrella **"cái ô"**, boot "chiếc ủng" (rain boot),
  bucket **"cái xô"**, can "bình tưới" (EN "watering can"), pinwheel **"chong chóng"**, lantern **"chiếc đèn lồng"**, birdhouse
  "nhà chim" (the balloon is the tug, never an answer); animals **"con chim / con vịt / con thỏ / con cú / con mèo / con bướm /
  con ong / con rùa"** (EN bird, duck, rabbit, owl, cat, butterfly, bee, turtle — no sheep (the cloud lamb), no whale (the
  surprise), no panda); RAINDROPS **"giọt mưa"** (also when counting aloud: "Một, hai, ba giọt mưa!"); dots "chấm"; shapes
  "hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục".
- Talk-time sounds / traits (`I18N.SOUNDS`, for lines that want them): bird "tweet tweet" / "chíp chíp", duck "quack quack"
  / "cạp cạp", cat "meow" / "meo meo", owl "hoo-hoo" / "hú hú", bee "buzz" / "vo ve".
- **`eggs`** is the counting kind for ages ≤ 4 — the internal id stays on purpose, but every line says **raindrops / giọt
  mưa**. The old kind `'bunch'` is still accepted everywhere (name, words, piecePhrase, count run, wrong, talkWrong) and says
  raindrop wording. Content gives raindrop pieces `nameKind 'eggs'` — handled like `'number'`.
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("mảnh ghép {color}"
  → "mảnh ghép màu đỏ", "cái xô màu đỏ") and **never write "màu {color}"** (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong drop names what was dropped, then the goal ("That’s the blue boot. Let’s find the red one!" /
  "Đây là chiếc ủng màu xanh dương. Mình tìm mảnh màu đỏ nhé!"). The near miss is not a mistake ("It goes here — look at the
  shadow!"); a piece that floats back into its cloud puff is not a mistake either. Maths never gives the answer away. Tested
  word ban: no / not / wrong / bad / fail / mistake / oops / fall / sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng /
  trật / đổ / ngã / không phải / nhầm.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".
  `ask(…, {next:true})` drops a leading "Bé ơi," after **every** VI prefix ("Thêm một mảnh nữa nhé! Bé tìm …", "Giờ thì bé tìm
  mảnh ghép màu đỏ nhé!"), and never puts a prefix ending in "nhé!" / "nào!" before a prompt that already says that particle.
  (The VI praise "Hay lắm!" became "Tài quá!" and "chẵn hay lẻ" became "chẵn hoặc lẻ", so no line contains the word "hay".)
- **Initials (age 6–7)** = content.js `PC.TOY_WORDS`: EN bird B, duck D, rabbit R, owl O, cat C, butterfly B, bee B, turtle T
  (6 distinct); VI words without classifier: chim C, vịt V, thỏ T, cú C, mèo M, bướm B, ong O, rùa R (7 distinct; the first
  written letter with tone marks dropped, the letter's own marks kept — same rule as content.js `initialOf`, so "chim" is C,
  not the digraph "ch"; tested). EN speech: "C is for cat!" → "see is for cat!"; VI "Chữ M, mèo!" → "Chữ mờ, mèo!".

## 1. API (`PC.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).
`e` = the world event **plus** `{ topic: world.topic, params: <current step's params>, promptKey: <current step's key>,
thing: <the piece's thing> }` (the world events already carry `thing` for pickup / tapPiece / placed; for `wrong` add the
dropped piece's thing if it is missing).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'cat'}`, `{obj:'bucket'}`, `{n:3, kind:'eggs'|'dots'}`; `{thing:{…}}` → its piece phrase; `{kind,value}` / `{nameKind,nameValue}` objects are named |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Find the red piece!" / "Now, where is the cat?" / "Giờ thì bé tìm …" |
| `sayPickup(lang, e, rng?)` | `pickup` → "The red bucket!", "The triangle!" (shapes5 "The blue star!"), "Three raindrops!", "Five dots!", "The cat!", "The big boot!", "Letter B!", "Small b!", "Five!" · vi "Cái xô màu đỏ!", "Cái ô màu xanh dương!", "Ngôi sao màu xanh dương!", "Ba giọt mưa!", "Con bướm!", "Cái ô nhỏ!", "Chữ B!" |
| `sayTap(lang, e, rng?)` | `tapPiece` → "The red boot!" / "Look, the red boot!" / "This is the red boot!" (vi "Nhìn nè, …", "Đây là … nè!") |
| `sayPlaced(lang, e, rng?)` | `placed` → "Click! The red watering can fits!" / "Cạch! Bình tưới màu đỏ vừa khít rồi!"; **`e.named`** (Mumu said the piece's name at pickup < 8 s ago) → `placed.any` "Click! It fits!" / "Cạch! Vừa khít rồi!"; **raindrops (`eggs`) / dots → the count run** "One, two, three raindrops!" / "Một, hai, ba giọt mưa!"; add/sub "Five! 2 + 3 is five!"; oddeven "Seven is odd!"; initial "C is for cat!" / "Chữ M, mèo!"; letters "Click! Letter B!" |
| `sayWrong(lang, e, rng?)` | `wrong` → colours "That’s the blue boot. Let’s find the red one!"; shapes "That’s the circle. Let’s find the triangle!"; shapes5 "That’s the red star. Let’s find the blue star!"; size "That’s the small boot. Let’s find the big one!" (vi "… Mình tìm chiếc ủng to nhé!"); animals "That’s the bird. Let’s find the cat!" (vi "Đây là con vịt. Mình tìm con rùa nhé!"); count "That one has four raindrops. Let’s find three raindrops!" (vi "Mảnh này có bốn giọt mưa. Mình tìm mảnh có ba giọt mưa nhé!"); letters "That’s letter D. Let’s find letter B!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "Duck starts with D! Let’s look again!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountRun(lang, n, kind?)` | "One, two, three raindrops!" / "Một, hai, ba giọt mưa!"; n = 1 "One raindrop!"; kind `'eggs'` (default, `'bunch'` = alias) / `'dots'` / a thing |
| `sayCountDone(lang, n, kind?, rng?)` | "Three raindrops! Hooray!" / "Ba chấm! Hoan hô!" (optional) |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | missed Talk answer: "It is blue! Good try!", "It is an oval! Good try!", "It is the owl! Good try!", "It is the big one! Good try!", "Là con ong đó! Bé cố gắng lắm!", "Là số bảy đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing}` — pass as `Voice.listen({choices:[{id, words}]})` |
| `piecePhrase(lang, thing, {art, color, size, bare})` | "the red bucket", "the triangle" (colour only with `color:true`), "three raindrops", "five dots", "the cat", "the big boot", "a red umbrella" / "an umbrella" / "an owl" (`art:'a'`), "letter B", "small b", "number five" / "cái xô màu đỏ", "cái ô màu cam", "hình tam giác", "ba giọt mưa", "con mèo", "chiếc ủng to", "chữ b thường", "số năm" |
| `phrase(lang, thing \| choice \| {nameKind, nameValue})` | the same for anything (ui.js aria labels) |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, obj ({size}), animal ({size}), word, number, dots, eggs (= raindrops), bunch (= eggs), letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers) |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "B is for", "starts with D", "Big B / small b"), + − =, " — " → ", ", "…" → ".", "Baa-baa" / "Ding-ding" / "Yum-yum" → "Baa, baa" …, vi "Hihi" → "Hi hi", vi "chữ B" → "chữ bờ"; "Mumu" unchanged |
| `initialOf(lang, animal)` | `{word, first}` ("vịt", "V"; "chim", "C"; "bướm", "B"; "ong", "O") |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS, OBJECTS, SHAPES, COLORS, PIECE_KINDS, NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, LETTER_VI, WORD_LIST, SOUNDS, MAX_COUNT (20)` |

### 1.1 World event → line (DESIGN §C.3 / §5.2) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *feedback interrupts* unless the prompt is still protected (the
guard in `speakPrompt` lasts until the prompt has actually been spoken: from its `onStart` **600 ms + 95 ms × chars**);
*the wrong / near-miss line is protected the same way* (the next pickup only plays its sound); *round-done praise and hints
queue*; *the count run queues* (never cut); *skip a new praise if one started < 1.2 s ago*; speech is log-only for
`speed > 1` (`Voice.setSpeed(n)`, also read from `?speed=` by `Voice.init`). **The balloon / cloud-puff events add no
new forced speech**: `trainOut` / `hay.back` are bubble-first and spoken only when nothing else is (never more talk than
before). Internal event and key names (`trainOut`, `train.out`, `hay.back`, `hayPuff`, `peg`, `chick`, `bubbles`, `bloom`,
kind `eggs`) are kept on purpose (DESIGN top: they are API); only the words changed.

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` (0 "A sunny day in Cloud Land!", 1 "A breezy day — the clouds are racing!", 2 "Pitter-patter, rain from the clouds!", 3 "Look, a rainbow over Cloud Land!" / "Xứ sở mây hôm nay nắng đẹp quá!", "Gió thổi vù vù — mây chạy đua kìa!", "Mưa rơi tí tách từ những đám mây!", "Nhìn kìa, cầu vồng trên xứ sở mây!") | interrupt (new chapter), weather queued |
| `round {round, surprise}` | `t('enter')` in the bubble ("Whoosh! The little balloon brings the cloud puffs!" / "Vù vù! Khinh khí cầu nhỏ kéo cụm mây tới rồi!"), not spoken — the prompt follows | — |
| `boardIn {x, y}` | — (cloud-frame slide-in "swoosh") | |
| `wave {}` (the balloon convoy starts drifting in) | — (burner "fwoosh" + bell "ding-ding"; the `enter` bubble already says it) | |
| `pieceLand {id, x, y}` | — (kept for the old per-piece sound hook; a soft cloud "poof") | |
| **`parked {row, x, y}`** (a convoy has stopped, pieces standing in the fluff) | — no words (a soft float-back + cloud puff; the prompt is about to be spoken and must win) | |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first && step > 0})` — bubble + voice; remember it for `pokeMumu` / `idle` | **protected prompt** (`priority: true`) |
| **`hayPuff {x, y}`** (a piece is pulled out of the cloud fluff) | — no words (cloud "poof" + rope creak; `weather.burst(x, y, {kind:'hay'})` = a fluffy cloud poof); the name comes from `pickup` | |
| `pickup {id, thing, x, y}` | `sayPickup(lang, e)` — the piece's name ("The red bucket!" / "Cái xô màu đỏ!") | interrupt, but never over a protected prompt (then skip: the cloud poof is enough); skip if the same piece was named < 2 s ago; **skip while a correction line (wrong / near miss / hint / assist) is playing — from its real start for max(2.5 s, its length)**; `placed` may still interrupt |
| `tapPiece {id, thing}` | `sayTap(lang, e)` (the piece wobbles in the fluff) | interrupt (not over a protected prompt) |
| `placed {id, slot, thing, x, y, count?}` | `sayPlaced(lang, e + {named})` (raindrops / dots: the count run "One, two, three raindrops!" / "Một, hai, ba giọt mưa!" — light the raindrops one by one with the words) | interrupt (feedback) |
| `stepDone {step, last}` | — (the next `ask` follows with the `next` wording; the placed line is the praise) | |
| `nearMiss {id, slot}` | `t('nearMiss')` ("It goes here — look at the shadow!") | interrupt unless protected (then queue); then **protected** |
| `wrong {id, got, want, streak, x, y}` | `sayWrong(lang, e)`; at most one wrong line per 1.5 s; after the 2nd miss the hint follows | interrupt unless protected (then queue); then **protected** |
| `peg {id, x, y}` (= the piece landed **back in its cloud puff**, every time) / `home {id}` | — by default (cloud "puff", puff dip). Optional key `hay.back` ("Poof! Back in the cloud!" / "Bụp! Về lại đám mây rồi!"): bubble only, or spoken only when nothing is speaking AND no wrong / near-miss line was said in the last 3 s (i.e. a drop off the board) — never after `wrong` | low priority |
| `soft {}` | — (pat sound + tiny board jiggle) | |
| `hint {id, slot}` / `assist {}` | `t('hint')` ("Mumu will help! This one goes here!") | **queue** |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` (≤ 4 times, then pause) | queue |
| `pokeMumu` | repeat the current prompt (> 3 s after it was asked, not while Mumu is still saying it) | interrupt |
| `roundDone {round, stars, misses}` | bubble only: `t('alive')` ("The picture is done — look, it moves!"); spoken: ONE line, `t('great')` (0 misses, with the child's name) or `t('praise')` | **queue**; skip a praise < 1.2 s after the previous |
| `ooh {}` | `t('ooh')` ("Wheee! Yippee!" / "Hihi, vui quá!") — only if nothing is speaking (the synth panda "wheee" carries it) | queue, low priority |
| `poof {id, x, y}` | — (sparkle pop of a leftover distractor) | |
| `boardOut {}` (the page turns) | bubble `t('rollup')` ("Turn the page!" / "Lật trang nào!"); speak it only if nothing is speaking | queue, low priority |
| **`trainOut {}`** (the balloon convoy floats off to the right) | `t('train.out')` ("Ding-ding! Bye-bye, little balloon!" / "Kính coong! Tạm biệt khinh khí cầu!") — bubble; speak **only if nothing is speaking** (it usually coincides with `rollup` / `plant`: then the bubble alone) | queue, lowest priority |
| `plant {i, x, y}` (the glowing bamboo seed lands, a bamboo grows) | `t('plant')` ("A new bamboo shoot is growing!" / "Một cây măng tre mới đang lớn lên!") — bubble always; speak only if nothing is speaking (the next round's prompt must win) | queue, low priority |
| `chick {}` (the cloud lamb hops along) | `t('surprise.chick')` ("A little cloud lamb! Hop, hop, hop!" / "Một chú cừu mây kìa! Nhảy lon ton, lon ton!") | queue, never over a protected prompt |
| **`chickTap {}`** (the cloud lamb shakes its wool) | `t('chick.tap')` ("Baa! The cloud lamb shakes its fluffy wool!" / "Be be! Chú cừu mây lắc bộ lông xù!") | interrupt (tap feedback), never over a protected prompt; at most one per 2 s |
| `bubbles {}` / `bubblePop {x, y}` (the baby sky whale) | `t('surprise.bubbles')` ("A baby sky whale is blowing bubbles!" / "Bạn cá voi con trên trời đang thổi bong bóng!") / `t('bubble.pop')` (at most one pop line per 2 s) | same |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` ("What colour is this boot?", "How many raindrops?", "Who is this?"); mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | interrupt; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` (heard: the next chapter waits `levelDoneTime`) | queue |
| `sessionDone {stars, pictures}` | bubble `t('party')` ("Look at all our cloud pictures!"); `doneTitle` = `t('session.done', {stars})` | — |
| `bloomWave {i, x, y}` | — (a "tok" per bamboo sway; no words) | |
| `bloom {}` | — (the giant bamboo shoot starts rising: "grow" sound) | |
| `bloomOpen {x, y}` (the gold star ribbon pops onto the giant bamboo shoot) | `t('bloom')` ("Look — a giant bamboo shoot! Yum-yum!" / "Nhìn kìa — một cây măng tre khổng lồ! Măm măm!"), then `t('session.done', {stars})` ("What a lovely day in Cloud Land! 12 stars! Hooray!" / "Một ngày ở xứ sở mây tuyệt quá! 12 ngôi sao!") | interrupt, then queue |

### 1.2 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice ("Mumu’s voice" / "Giọng của
  Mumu"), mic, done, stars, chapter {n}, allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing,
  tapOrSay, listening ("Mumu is listening…" / "Mumu đang nghe…"), tapMumu, tapHint ("Drag a piece into its shadow"), skip,
  gallery ("Our cloud pictures" / "Tranh xứ sở mây của bé"), langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colour Pieces" / "Mảnh ghép sắc màu", shapes "Shape Puzzles" / "Ghép hình khối",
  size "Big and Small" / "To và nhỏ", count "Let’s Count" / "Cùng đếm nào", animals **"Animal Friends" / "Những bạn thú đáng yêu"**,
  letters "Letter Puzzles" / "Ghép chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3** (moods sunny, breezy, rain, rainbow): see the `level` row above.
- **Prompts** (3 wordings; required params → else the fallback) — exactly what content.js sends: `p.colors {color}`
  ("Find the red piece!" / "Bé ơi, tìm mảnh ghép màu đỏ nhé!"), `p.shapes {shape}`, `p.shapes5 {shape, color}` (→ `p.shapes`),
  `p.size {size, obj}` ("Find the big boot!" / "Bé ơi, tìm cái ô to nhé!"; → `p.sizeAny {size}`), `p.animals {animal}`
  ("Where is the cat?" / "Con mèo đâu rồi nhỉ?"), `p.count {n, kind 'eggs'|'dots'}` ("Find the piece with three raindrops!" /
  "Bé ơi, tìm mảnh có ba giọt mưa nhé!" / "… with seven dots!"), `p.letters {letter}`, `p.lower {letter, small}`,
  `p.initial {letter, animal}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`; `p.any`; `p.next`.
- **Lines**: `pickup {thing}`, `tap {thing}`, `placed {thing}`, `placed.label {label}`, `placed.parity {num, parity}`,
  `placed.initial {letter, word}`, `placed.sum {expr, ans}`, `placed.any`, `countDone {n}`, `nearMiss`, `wrong.thing {got,
  want}`, `wrong.count {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`, `wrong.initial {word, first}`,
  `wrong.any`, `stepDone`, `alive`, `ooh` (+ `{child}` in one variant), `enter`, **`train.out`**, **`hay.back`**
  (optional), `rollup` (= the page turn), `plant`, `bloom`, `surprise.chick`, `chick.tap`, `surprise.bubbles`, `bubble.pop`,
  `hint`, `idle`, `praise`, `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors {obj}` "What colour
  is this boot?" / "Chiếc ủng này màu gì nhỉ?" (never says the colour; → `talk.colorsAny`), `talk.colorsWhich {color}`;
  `talk.shapes {shape}` (→ `talk.shapesAny`), `talk.shapes5 {shape, color}`; `talk.size {size, obj}` "Which pinwheel is
  big?" / "Cái xô nào nhỏ nhỉ?" (→ `talk.sizeOne` → `talk.sizeAny`); `talk.count {n, kind}` "How many raindrops?" / "Có mấy
  giọt mưa nào?" (never says n); `talk.animals {animal}` "Where is the rabbit?" (without `{animal}` → "Who is this?"),
  `talk.animalsWho`; `talk.letters`, `talk.lower`, `talk.initial {word|animal}`, `talk.add / talk.sub {a, b}` (→ `talk.calc`),
  `talk.oddeven`; `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`.
- **Changes vs the Hay Wagon fork** (for main.js): every key kept, all re-worded for Cloud Land; no key was renamed, added
  or removed. `I18N.SOUNDS` added (optional Talk-time animal sounds). `speech()` lost the giraffe-hum rules and gained "Hihi"
  → "Hi hi" and the "Baa-baa" / "Ding-ding" / "Yum-yum" comma pause.

### 1.3 Names (DESIGN §C.2 / §C.6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| obj | kite, umbrella, boot, bucket, watering can (can), pinwheel, lantern, birdhouse (+size "big boot") | con diều, cái ô, chiếc ủng, cái xô, bình tưới, chong chóng, chiếc đèn lồng, nhà chim (+size "chiếc ủng to") |
| animal | bird, duck, rabbit, owl, cat, butterfly, bee, turtle (+size) | con chim, con vịt, con thỏ, con cú, con mèo, con bướm, con ong, con rùa (+size "con thỏ nhỏ") |
| word (initial) | as animal (B, D, R, O, C, B, B, T) | chim C, vịt V, thỏ T, cú C, mèo M, bướm B, ong O, rùa R |
| eggs (= raindrops; bunch alias) / dots | one raindrop, three raindrops / one dot, five dots | ba giọt mưa / năm chấm |
| size | big, small | to, nhỏ |
| number 0–20, letter, sum, diff, parity | words; letters as written; "two plus three"; odd / even | words; kindergarten phonics (b → bờ, c → cờ, k → ca …); "hai cộng ba"; lẻ / chẵn |

Spoken extras (`words`, always also without diacritics, numbers also as digits):
- EN objects: "brolly", "parasol" (umbrella); "wellies", "rain boot", "gumboot" (boot); "pail", "sand bucket" (bucket); "can"
  (watering can); "pin wheel", "whirligig", "spinner" (pinwheel); "lamp", "paper lantern" (lantern); "bird house", "bird box",
  "nest box" (birdhouse).
- EN animals: "birdie", "bluebird", "robin"; "duckling", "ducky"; "bunny"; "owlet"; "kitty", "kitten", "pussycat";
  "butterflies"; "bumblebee", "honey bee"; "tortoise"; and the sounds a child may answer with ("tweet", "quack", "hoot",
  "hoo hoo", "meow", "buzz").
- VI objects (Southern + Northern): **"ô" / "dù" / "cây dù"** (umbrella); "ủng", "đôi ủng"; "xô", "xô nước", **"thùng" / "cái
  thùng"** (bucket); "bình"; "cái chong chóng", "chong chóng giấy"; **"đèn lồng" / "lồng đèn"**, "đèn", "cái đèn" (lantern);
  "tổ chim", "nhà cho chim"; "diều".
- VI animals: "chim", "chú chim", "chim non"; "vịt", "vịt con"; "thỏ", "thỏ con"; **"cú" / "cú mèo"**; "mèo", "mèo con";
  "bướm", "bươm bướm"; "ong", "ong mật"; "rùa", "rùa con".
- "mèo" vs "cú mèo", "đèn" vs "đèn lồng", "ô" vs "cái ô", "bird" vs "birdhouse" (different kinds anyway): the longer form
  wins, so both resolve right (tested). "xanh" alone is ambiguous (no match), "con" alone matches nothing. Objects and
  animals are never in the same Talk choice set.

## 2. Voice (`PC.Voice`) — the proven engine
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**, `say` resolves `{spoken:false, reason:'speed'}`; `init` reads `?speed=`),
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `PC.debug.voiceLog`, also when muted or at test speed), `spoken(lang, text)`, `RATE` 0.9 /
`PITCH` 1.25, `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null,
transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox …) −60. Lists are read
  at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Mumu: **rate 0.9, pitch 1.25** (a small, bright little girl panda — a touch higher than the sister games' 1.15–1.2;
  above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese tones). Unchanged from the fork: it already suits her.
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting; skill "Loud, clear sound"
  rule). TTS loudness itself is the phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s,
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.

## 3. iOS / Safari findings (re-checked 9 Nov 2026, reviewed again 2 Dec, 6 Dec and 21 Dec 2026 — nothing new known since; no change needed in voice.js)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet).
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale"). main.js must call `PC.Voice.unlock()`
  (and `PC.Audio.unlock()`) **synchronously inside the Play button's handler** — not after an `await` / `setTimeout`,
  which leaves the gesture — and again on every later tap (cheap: it only resumes a paused synth after the first time).
- **Mute switch**: `speechSynthesis` plays even with the ring/silent switch on, Web Audio does not unless the session type is
  `'playback'` — so with the switch on the child hears Mumu but no sound effects until `Audio.unlock()` has set it.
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

## 4. Input (`PC.Input`) — one-finger DRAG
```js
const detach = PC.Input.attach(canvas, {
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
- New object / animal: `OBJECTS` / `ANIMALS`, `NAMES.*.obj|animal|word`, `WORDS.*`, `WORD_LIST` (keep it equal to content.js
  `PC.TOY_WORDS`), the lists at the top of the test, run the test (it also bans the Hay Wagon farm words (`FARM_EN` /
  `FARM_VI`), the old Puzzle Town words (`OLD_THEME`), the Treasure Map pirate words (`PIRATE_THEME`) and the Rainy Garden
  words (`GARDEN_THEME`) — add the current Cloud Land words to a new ban list when re-theming again, and drop from the older
  lists any word the new theme uses on purpose).
- New language: `LANGS`, `NAMES[xx]` (all kinds), `ITEMS` / `RUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `WORD_LIST[xx]`, a
  complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`, `piecePhrase` word order;
  `voice.js`: `LANG_TAG`, `PREFERRED`.
