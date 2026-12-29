# Coco's Star Camp — Voice, language and input

Files: `game/js/i18n.js` (`OD.I18N`), `game/js/voice.js` (`OD.Voice`), `game/js/input.js` (`OD.Input`).
Test: `node tests/unit/i18n_voice.test.js` (≈ 31 000 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` key that `index.html` / `ui.js` / `main.js` use, 3 wordings per
instruction / frequent line, every prompt × value sweep, `p.seq` routing (first / next, numbers 1–12, letters), every name
kind × value (colours, shapes, sizes, animals, **pic** names, numbers 0–20, EN letters A–Z, Vietnamese letters), `words()`
matched back by the matcher, exact DESIGN example lines, a sweep of every connect label / wrong pair / notYet / reveal /
alive line, **a koala / painting word ban** (koala, Kiki, paint, brush, easel / gấu túi, tô màu, hộp sơn, cọ …), **a Tobi-world
ban** (chalk, café, hedgehog, ladybug, pigeon, city, scarf / phấn, cà phê, quán, nhím, bọ rùa, bồ câu, phố, thành phố — in every
line AND every name table; old city *picture* names such as bus / tram stay allowed while pictures.js still has those
templates), **a dot ban** (no "dot" / "chấm" in any line: every dot is a star), the static text of `index.html` +
`manifest.webmanifest`, a
**negative-word ban** (wrong, no, not, bad, mistake, oops, sorry … / sai, không đúng, chưa đúng, nhầm, không phải … — the
only "not" allowed is "Not yet!" in `notYet`), no unfilled `{param}`, speech text (`Coco` → `Ki Cô`), the input layer
(incl. coalesced moves), the parent gate, the voice queue / interrupt / unlock with a fake `speechSynthesis`, the recognizer.
Optional, failure-tolerant checks: when `pictures.js` loads, every template's `name` must have an EN + VI picture name;
when the NEW `content.js` (it mentions `p.seq`) loads, every `promptKey` + params + dot label + Talk question it makes for
ages 3–7 must render clean. A load error in those files (another engineer mid-rewrite) prints a NOTE, never a failure.

### What changed versus Tobi's Chalk Dots (25 Dec 2026)
- All text rewritten for **Coco the baby fox** (she/her) at a mountain camp: title "Coco's Star Camp" / "Cáo Coco Nối Sao Trên
  Núi", logo "Coco's" / "Star Camp", "Cáo Coco" / "Nối Sao Trên Núi", home-screen name **"Coco's Stars"** (index.html
  `apple-mobile-web-app-title`, manifest `short_name`), welcome introduces **Glim the firefly** ("đom đóm Glim").
- Vocabulary: dot → **star** ("Find the red star!" / "Bé tìm ngôi sao màu đỏ nhé!"), chalk line → **star-thread** (vi
  **sợi chỉ sao**), board → **star map** (vi **bản đồ sao**); `dotPhrase` colour = "the red star" / "ngôi sao màu đỏ"; name
  kind `dots` = "three stars"; `talk.countAny` = "How many can you count?" (the Talk count prompt still says "balloons":
  Talk time still draws balloons, `spot: 'balloon'`).
- Weather: "Good morning, mountains!", "Sunny noon by the lake!", "Pretty pink sunset at camp!", "Good night, stars!".
- Surprises — **keys kept**, words changed: `surprise.ladybug` / `bug.tap` = the **squirrel** on the banner rope ("Wheee! A
  squirrel somersault!" / "Vèo! Bạn sóc nhào lộn nè!"); `surprise.pigeon` / `pigeon.tap` = the **owl** ("Hoo-hoo!" / "Hù hù!").
- Animals `OASIS_ANIMALS = bear, owl, deer, squirrel, rabbit, frog, duck, bird` (+ clues, words, `WORD_LIST`); the city
  animals cat / dog / mouse were removed (names, clues, words — nothing referenced them).
- Pictures: the camping set `pic.tent … pic.mug` (DESIGN §0) + aliases (`pine_tree → pine`, `camp_fire → campfire`,
  `flag → pennant`, `camper_van → camper`, `log_cabin → cabin`, `paper_lantern → lantern`, `toy_boat → sailboat` …); old city
  picture names kept only while pictures.js still has those templates; pigeon / hedgehog / ladybug / café / bakery / kiosk
  pictures removed. `alive.float` now fits boats, lanterns and balloons ("Off it sails!"), `alive.glow` "Look, it's glowing!".
- Speech: Vietnamese voices also get **"Glim" → "Gờ Lim"** (the cluster is otherwise clipped to "Lim"); "Coco" → "Ki Cô" kept.
- voice.js / input.js: comments only.

### What changed versus Kiki Paints the City (7 Dec 2026)
- All text rewritten for Coco the hedgehog and his chalkboard: title "Coco's Chalk Dots" / "Cáo Coco Nối Chấm Phấn",
  logo "Coco's" / "Chalk Dots", "Cáo Coco" / "Nối Chấm Phấn", welcome, tagline, weather lines for the café street.
- Vietnamese TTS: `I18N.speech('vi', …)` turns **"Coco" into "Ki Cô"** (the old "Ki Ki" rule is gone).
- Prompts are "find the dot": `p.colors, p.shapes {shape, color?}, p.size {size, shape}, p.animals, p.lower, p.initial
  {letter, word}, p.add, p.sub, p.oddeven, p.seq {kind, value, first?, start?}` (DESIGN §5.1).
- Removed the painting keys: `p.tapPart, p.shapes5, p.count, p.letters, say.pick*, say.paint.*, wrong.color, wrong.part,
  needPaint*, notThis*, already.dot, stepDone, finish, surprise.pot, surprise.flower, flower.tap` and the helpers
  `sayPick, sayPaint, sayNeedPaint, sayNotThis`.
- New keys: `say.connect.*`, `wrong.seq`, `notYet` (+ `.any`), `dragCancel`, `close`, `reveal {pic}` (+ `.any`),
  `surprise.ladybug`, `bug.tap`, `p.sizeOne`, `p.seq.first / p.seq.letter / p.seq.letterFirst` (routed automatically).
- New helpers: `sayConnect, sayNotYet, sayReveal, dotPhrase, picKey, picName`; new name kind **`pic`** (`PICS` table +
  `PIC_ALIAS`: `fire_truck → firetruck`, `ice_cream → icecream`, `toy_boat → sailboat`, `hot_air_balloon → balloon` …).
- voice.js: comments only, plus a rename artifact fixed in the novelty-voice AVOID list (`'TOBIEWORD organ'` → `'pipe organ'`).
- input.js: moves are forwarded per **coalesced sample** (draw-to-connect at full rate); contract documented at the top.

## 0. Wording principles (Coco)
- **Coco** is a cheerful baby fox (she/her) in a sage knitted beanie. EN "Coco" ("Coco the little fox" in the welcome);
  VI titles "Cáo Coco", lines "cáo Coco" / "Coco". Her friend **Glim** the firefly (VI "đom đóm Glim") glows on the pen
  star. **TTS**: English voices say "Coco" / "Glim" as written; Vietnamese voices get **"Ki Cô"** and **"Gờ Lim"**
  (`I18N.speech`) — the display text keeps "Coco" / "Glim".
- **Star vocabulary**: star / join / draw / star-thread / star map — vi **ngôi sao / nối / vẽ / sợi chỉ sao / bản đồ sao**.
  Every prompt says what to find ("Find the red star!", "Where is two?"). Never "dot" / "chấm" (tested).
- **Classifiers**: animals "con gấu", "con cú", "con hươu", shapes "hình tròn", letters "chữ B", numbers "số năm",
  pictures "cái lều", "ngọn núi", "lá cờ", "căn nhà gỗ", "chiếc xuồng", "đống lửa trại", "cây thông", colours "ngôi sao màu đỏ".
- **Colours**: `name('vi','color','red')` = "màu đỏ"; VI lines put `{color}` after the noun ("ngôi sao {color}") and never
  write "màu {color}" (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong star names what was tapped, then the goal ("That’s the blue star. Let’s find the red star!").
  Maths and the first-letter topic never give the answer away. `notYet`, `already`, `dragCancel` are not mistakes.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".

## 1. API (`OD.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'bear'}`, `{pic:'tent'}`; objects `{kind,value}` / `{nameKind,nameValue}` → named / dot phrase |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, animal ({size}), word, pic, part, spot ({n}), clue, number, dots, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms for Talk-time (lower-case + no-diacritic forms, digits, "số năm", animal sounds) |
| `phrase(lang, thing)` | "the circle", "letter D", "small b", "number five", "2 + 3" · vi "hình tròn", "chữ D", "chữ b thường", "số năm" |
| `dotPhrase(lang, thing)` | a star dot for a sentence: "the red star", "the big star", "the red heart", "the bear", "number two", "small b", "the small one" · vi "ngôi sao màu đỏ", "hình ngôi sao to", "con gấu", "số hai", "chữ b thường", "cái nhỏ" |
| `sayConnect(lang, ev)` | `connect` → names the label (see 1.2) |
| `sayWrong(lang, ev)` | `wrong` → names the tapped dot, then the goal (see 1.2) |
| `sayNotYet(lang, {want})` | "Not yet! First the red star." / "Từ từ nhé! Trước tiên là ngôi sao màu đỏ nè!" (no want → `notYet.any`) |
| `sayReveal(lang, ev \| name)` | "What is it? … It’s a tent!" / "Là gì đây? … Là cái lều!" (reads `ev.name`, `ev.pic` or `ev.templateId`; unknown → `reveal.any`) |
| `sayAlive(lang, {kind, name \| templateId})` | "Bye-bye, camper van! Beep beep!" / "Tạm biệt xe cắm trại! Bíp bíp!"; kind only → "Beep beep! There it goes!" / float "Off it sails!"; unknown kind → `alive.any` |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`) |
| `talkWrong(lang, choice)` | missed Talk answer: "It is an oval! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `speech(lang, text)` | TTS text (Voice.say calls it): EN letter names ("letter D", "Big B / small b", "B is for", "starts with B", a lone capital before punctuation "Now C!" → "Now see!"), `+ − =`, `…` → a pause; VI "chữ B" → "chữ bờ", **"Coco" → "Ki Cô"**, **"Glim" → "Gờ Lim"** |
| `picKey(v)`, `picName(lang, v)` (= `thingName`) | template id / name → pic key / name (`'pine_tree'` → `pine` → "pine tree" / "cây thông"; unknown → null / '') |
| `initialOf(lang, v)` | `{word, first}` ("ếch", "Ê"; "hươu", "H"; "cái lều", "C") |
| `setChild(name)`, `has`, `keys`, `raw` | `{child}` default for every `t()`; key checks |
| constants | `langs, TOPICS, OASIS_ANIMALS, SPOTS, PICS (=THINGS), PIC_ALIAS, ALIVE_KINDS, NAME_KINDS, PROMPTS, PARAMS, NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT` |

### 1.1 Event fields the helpers read (main passes the world event + what it knows)
- **`ev.topic`** (main's `ev2` adds `world.topic`) and **`ev.params`** (the current step's params) switch the maths /
  parity / first-letter / sequence lines.
- **label** — `ev.label` (a dot label `{kind, value, color?, size?}`), or `ev.dot.label`, or `ev.nameKind/nameValue`.
- **got / want** — `{nameKind, nameValue}` or a dot label `{kind, value, size?, color?}`. **Pass the tapped dot's `label`
  as `got` and the target dot's `label` as `want` when you have them** — size and colour come along ("That’s the small
  star. Let’s find the big star!"); a bare `{nameKind:'size', nameValue:'big'}` gives "the big one".
- `ev.mode === 'seq'` (or topic `count` / `letters`) → the sequence line ("That’s four! First we need two.").

### 1.2 World event → line (DESIGN §5.2) — what main.js should call
"interrupt" = `feedback(txt)` (interrupts unless the prompt is still protected); "queue" = `speak(txt)`; "prompt" =
`speakPrompt(txt, {priority:true})` (protected until it has been heard).

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)` then `t('weather.'+w)` — 0 "Good morning, mountains!" · 1 "Sunny noon by the lake!" · 2 "Pretty pink sunset at camp!" · 3 "Good night, stars!" (vi "Chào buổi sáng, núi ơi!" · "Buổi trưa nắng ấm bên hồ!" · "Hoàng hôn hồng hồng ở khu cắm trại!" · "Chúc ngủ ngon, các ngôi sao!") | interrupt, then queue |
| `round {surprise}` | `t('enter')` ("A new star map! Let’s join the stars!" / "Bản đồ sao mới rồi! Mình cùng nối sao nhé!") — bubble only; `surprise:'ladybug'` (the squirrel) → `t('surprise.ladybug')` after the first prompt; the owl (`pigeon`) announced when it glides in | bubble / queue |
| `ask {first, follow}` | `t(step.promptKey, Object.assign({first: e.first}, step.params))` — content already puts `first` / `start` in `p.seq` params. Seq rounds (`follow`): the count word of the connect just before rides along as ONE line, `I18N.joinLines(lang, count, prompt)` → "Three! … Now four!" / "Ba! … Giờ số bốn nè!", so the 2-line queue never drops a count word (a Coco tap repeats the prompt alone) | **prompt** (protected) |
| `dotPop`, `dragStart`, `lineDone`, `dust`, `puff`, `hop` | sound / particles only | — |
| `connect {label, n, total, last}` | `sayConnect(lang, ev2(e))` — "Red!", "Two!", "The bear!", "Big star!", "C!", "Small b!", "B is for bear!", "2 + 3 is five!", "Four is even!" (count rounds: just the number word) | seq rounds: held and said with the next prompt (see `ask`), the last one alone (queue); **interrupt** otherwise |
| `wrong {got, want}` | `sayWrong(lang, ev2(e))` — throttle 1.5 s | interrupt |
| `notYet` | `sayNotYet(lang, {want: target label or {nameKind, nameValue} of the step})` — throttle 2.5 s; not a mistake | interrupt |
| `already` | `t('already')` ("We joined that one already! Find the next star!") — throttle 2.5 s | queue, only when `canInterrupt()` |
| `dragCancel` | `t('dragCancel')` ("Draw the thread to a star!") — **once per round**, else silent | interrupt |
| `soft {offPen}` | a stroke that did not start on the glowing pen dot and ended off the dots: `t('startAtPen')` ("Start at the glowing star!" / "Bắt đầu từ ngôi sao đang sáng nhé!") — **once per round**; other `soft` (a long press off the dots): a pat sound only | interrupt |
| `stepDone` | sound only (the connect line already named it) | — |
| `close` | `t('close')` ("Let’s close it up!") — **bubble only, not spoken** (the last count word finishes; the reveal line follows) | — |
| `reveal {name}` | `sayReveal(lang, e)` ("What is it? … It’s a tent!") | interrupt (the closing moment) |
| `alive {kind}` | `sayAlive(lang, {kind, name: round.name})` ("Bye-bye, canoe! Off it sails!") | queue |
| `roundDone {stars}` | `t('great')` only on the chapter's last 3★ picture | queue |
| `hint` | `t('hint')` ("This one! Tap the glowing star." / "Glim will help! This star!") | queue (after the feedback line) |
| `assist` | sound only | — |
| `idle` | `t('idle') + ' ' + current prompt` (≤ 4×) | queue |
| `pokeCoco` | repeat the prompt word for word | prompt |
| `pigeon` / `pigeonTap` (the **owl**) | `t('surprise.pigeon')` ("Look! A little owl is gliding by!") / `t('pigeon.tap')` ("Hoo-hoo!" / "Hù hù!") | queue / interrupt-if-allowed |
| `ladybug` / `bugTap` (the **squirrel**) | `t('surprise.ladybug')` ("Look! A squirrel on the rope!") / `t('bug.tap')` ("Wheee! A squirrel somersault!" / "Vèo! Bạn sóc nhào lộn nè!") | queue / interrupt-if-allowed |
| `talk` / `talkAsk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, choice)` | prompt / interrupt |
| `sessionDone {stars}` | `t('party')`, `t('session.done', {stars})` | interrupt, queue |

Rule of thumb: **feedback interrupts** (connect in pick mode, wrong, notYet, dragCancel, reveal), **praise and hints queue**
(great, hint, alive), **count words ride with the next prompt**, **prompts are protected** (never cut off by praise / hints).

### 1.3 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic, done, stars, chapter {n},
  allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay, listening, tapCoco, tapHint
  ("Tap the next star, or draw a star-thread to it"), skip, gallery, langName.en, langName.vi`.
- **topic.\***: colors "Colour Stars" / "Sao màu sắc", shapes "Shape Stars" / "Sao hình khối", size "Big and Small", count
  "Count the Stars" / "Đếm và nối sao", animals "Forest Animals" / "Các con vật trong rừng", letters "ABC Stars" / "Nối sao
  chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3**, **enter**.
- **Prompts** (3 wordings; required params → else the fallback):
  `p.colors {color}` · `p.shapes {shape, color?}` · `p.size {size, shape}` (→ `p.sizeOne {size}`) · `p.animals {animal}`
  (+ derived `{clue}`) · `p.lower {letter, small?}` · `p.initial {word, letter?}` (never says the letter; `word` = an
  animal id, a picture id or the language's word) · `p.add {a, b}` · `p.sub {a, b}` · `p.oddeven {parity}` ·
  **`p.seq {kind 'number'|'letter', value, first?, start?}`** → routed to `p.seq` ("Now three!"), `p.seq.first`
  ("Start at one! Where is two?"), `p.seq.letter` ("Now C!"), `p.seq.letterFirst` ("A, then … B! Where is B?"); `start`
  defaults to value − 1 / the letter before. Anything else / missing → `p.any`.
- **Clues** `clue.<animal>` (OASIS_ANIMALS): bear "Who loves honey?" / "Ai thích ăn mật ong?", owl "Who says hoo-hoo?" / "Ai kêu
  hù hù?", deer "Who has little antlers?" / "Ai có cặp sừng nhỏ?", squirrel "Who has a big fluffy tail?" / "Bạn nào có cái
  đuôi xù to?", rabbit "Who has long ears?" / "Bạn nào có đôi tai dài?", frog ribbit / ộp ộp, duck quack quack / cạp cạp,
  bird tweet tweet / chíp chíp.
- **Connect**: `say.connect.color {color}`, `.shape {shape, color?, size?}`, `.animal {animal}`, `.letter {letter}`,
  `.lower {letter}`, `.initial {letter, word}`, `.sum {expr, ans}`, `.parity {num, parity}`, `.any`; numbers use `count.N`.
- **Feedback**: `wrong.dot {got, want}`, `wrong.seq {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`,
  `wrong.initial {letter, word}`, `wrong.any`, `notYet {want}` (+ `.any`), `already`, `dragCancel`, `close`,
  `reveal {pic}` (+ `.any`), `alive.{drive, hop, fly, float, glow}` (+ `.thing {thing}`), `alive.any`.
- **Surprises** (key names kept from the fork): `surprise.pigeon`, `pigeon.tap` = the owl; `surprise.ladybug`, `bug.tap` = the squirrel.
- **Praise / help**: `praise`, `great {child}`, `party`, `hint`, `idle`, `session.done {stars}`, `count.0..20`.
- **Talk**: `talk.intro, talk.right, talk.<topic>` (11) + `talk.*Any`, `talk.calc`, `talk.sizeOne`,
  `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`. Questions never contain the answer.

### 1.4 Names
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ … |
| shape | circle, square, triangle, star, heart, rectangle, diamond, oval | hình tròn, hình vuông, hình tam giác, hình ngôi sao, hình trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| size | big, small | to, nhỏ |
| animal | bear, owl, deer, squirrel, rabbit, frog, duck, bird | con gấu, con cú, con hươu, con sóc, con thỏ, con ếch, con vịt, con chim (word: gấu, cú, hươu, sóc, thỏ, ếch, vịt, chim) |
| pic — camping set | tent, mountain, flag (`pennant`), camper van, log cabin, canoe, sailboat, hot-air balloon, kite, lantern, backpack, fish, pine tree, campfire, mug | cái lều, ngọn núi, lá cờ, xe cắm trại, căn nhà gỗ, chiếc xuồng, thuyền buồm, khinh khí cầu, con diều, cái đèn lồng, ba lô, con cá, cây thông, đống lửa trại, cái ca |
| pic — others (≈ 70 in `PICS`) | bear, owl, deer, fox, firefly, pine cone, acorn, moon, star, flower, boat, car … + the forked city templates still in pictures.js (bus, taxi, fire truck, ice-cream cart, shop, scooter, tram, party hat, traffic cone, pizza slice) | con gấu, con cú, con hươu, con cáo, con đom đóm, quả thông, hạt sồi, mặt trăng, ngôi sao, bông hoa, con thuyền, xe ô tô … |
| number | zero … twenty | không … hai mươi |
| letter | A–Z (speech: ay, bee, see …) | kindergarten phonics: a, bờ, cờ, dờ, đờ, e, ê, gờ, hờ, i, ca, lờ, mờ, nờ, o, ô, ơ, pờ, quờ, rờ, sờ, tờ, u, ư, vờ, xờ, i dài |
Accepted spoken forms for the camping pictures (`words(lang, 'pic', v)`, + every no-diacritic form): tent "tents, camping
tent" / "lều, lều trại, túp lều"; mountain "hill" / "núi, đỉnh núi"; pennant "flag, camp flag" / "cờ, cờ đuôi nheo"; camper
"camper, van, caravan" / "xe nhà"; cabin "log cabin, hut, house" / "nhà gỗ, ngôi nhà gỗ"; canoe "kayak, boat" / "xuồng,
thuyền"; lantern "lamp, light" / "đèn lồng, đèn"; backpack "rucksack, bag" / "ba lô, balo, cặp"; pine "pine, tree, fir tree" /
"thông, cây"; campfire "fire, bonfire" / "lửa trại, đống lửa, lửa"; mug "cup" / "ca, cốc, ly". Animals also accept their
sounds and baby words: "teddy bear, cub", "hoo hoo, owlet", "fawn, baby deer" / "gấu con", "cú mèo, hù hù", "con nai, nai con".
New picture template: add `key: ['en', 'vi']` to `PICS` (or an alias to `PIC_ALIAS`) and run the test — it fails for a
`pictures.js` template `name` without one.

## 2. Voice (`OD.Voice`) — the proven engine, unchanged
`init({lang, enabled})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `OD.debug.voiceLog`, also when muted), `spoken(lang, text)`, `RATE` 0.9 / `PITCH` 1.2,
`canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null, transcript, reason?}>`,
`stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)` (fuzzy), `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium preferred; novelty voices (Fred, Albert, Zarvox, Pipe Organ …) avoided.
  Lists are read at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Coco: **rate 0.9, pitch 1.2** (a small bright baby fox; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese tones).
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s —
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.
- Disable speech for `speed > 1` (log only — the high-speed playtest reads `OD.debug.voiceLog`).

## 3. iOS / Safari findings (re-checked 7 Dec 2026)
- **Vietnamese voice**: iPhone/iPad ship without a usable Vietnamese voice on many devices. Parents enable one in
  **Settings → Accessibility → Spoken Content → Voices → Vietnamese** (Linh; download the Enhanced one if offered).
  `hasVoice('vi') === false` → show `ui.voiceMissing` (the game still works — every line is in the bubble).
- **iOS 26 voices**: the voice chosen in Settings › Spoken Content is not applied to web speech, and downloaded Enhanced
  voices are often missing from `getVoices()` → we always set `utterance.voice` by name (Samantha / Linh are built in).
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled
  (Settings → Siri, and Settings → General → Keyboard → Enable Dictation; it usually needs a network) and is **missing in
  Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed` turns it off for the session. Apple's on-device
  SpeechAnalyzer (iOS 26) is native-only. The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the
  next `unlock()`; lines queued before the first tap are re-timestamped.
- **Audio session**: Web Audio is on the *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+; `Audio.unlock()` sets it). While the mic listens, `voice.js`
  switches to `'play-and-record'` and restores the previous type afterwards.
- A recognizer `start()` after an `<audio>` element played may never fire events → no `<audio>`, a fresh recognizer per
  `listen()`, a 7 s timeout always resolves. After backgrounding the synthesizer can stay paused → `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind (iOS < 16.4; tested).
- **Pointer events**: iOS Safari 13+ has Pointer Events; `getCoalescedEvents()` exists from Safari 17 — older iOS just
  sends one move per frame (≈ 60 Hz; a very fast swipe can jump ≈ 40–60 px between samples — the world may want to
  test the segment between two samples against the dot hit circles, not only the point).

### 3.1 Current iOS notes (25 Dec 2026) — for the star camp text; NOT yet verified on a device
- All notes above still hold (nothing in voice.js / input.js changed). The points below are design reasons and things to
  listen for in the next on-device check (iPhone + iPad, Samantha + Linh); update this list with what you actually hear.
- **"Glim" in Vietnamese**: a Latin consonant cluster "Gl" is not Vietnamese, so a vi voice may clip it to "Lim" or spell
  it out. `I18N.speech('vi', …)` sends **"Gờ Lim"** (same idea as "Coco" → "Ki Cô"). If Linh says it well raw, drop the rule.
- **"Hoo-hoo!" / "Hù hù!"**: kept as a short line of its own (the owl tap) so it is not swallowed inside a longer sentence;
  keep the hyphen in English ("Hoohoo" may be read as one word).
- New Vietnamese words to listen for at rate 0.9: "đom đóm", "sợi chỉ sao", "bản đồ sao", "đống lửa trại", "chiếc xuồng",
  "cặp sừng", "mật ong". If any tone smears, slow that line only with `say(text, {rate: 0.85})`, not the global RATE.
- **Recognizer**: children say the deer as "nai" (South) or "hươu" (North) — both accepted; a recognizer may write "cú" as
  "cu" and "ba lô" as "balo" — both accepted (the matcher also strips diacritics).
- Unchanged blocker: no web speech recognition in Home-Screen (standalone) mode; tap answers always work.

## 4. Input (`OD.Input`) — one-finger TAP + DRAW
```js
const detach = OD.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px
  down:   (x, y, ev) => world.pointerDown(x, y),
  move:   (x, y, ev) => world.pointerMove(x, y), // EVERY sample while pressed (coalesced samples one by one, in order)
  up:     (x, y, ev) => world.pointerUp(x, y),   // the world decides tap (< 24 px) vs drag (> 18 px from the pen dot)
  cancel: ()         => world.cancelDrag(),      // pointercancel / lost capture / blur / hidden / detach.cancel()
  hover:  (x, y)     => {},                      // optional, mouse without a button
  coalesced: false                               // optional opt-out (default: coalesced samples on)
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Callbacks receive two NUMBERS `(x, y)` in logical px, then the raw event — never a point object.** Per finger: `down`,
`move`*, then exactly one of `up` / `cancel`; nothing after it. Non-finite points are dropped; an `up` without a mappable
point becomes `cancel()`. A handler that calls `detach.cancel()` inside `move` stops the rest of that coalesced batch.
- **One active pointer**, pointer capture (moves keep arriving when the finger leaves the canvas / crosses the HUD), window
  fallback without double delivery. Extra fingers are ignored; a new `isPrimary` touch, a mouse press replacing a touch,
  a missing touch (fallback) or ≥ `STALE_MS` (6 s) of silence end the old finger with `cancel()`.
- Targets `button, .screen, #hud, .no-game-input` are skipped on press. Touch + mouse fallback without `PointerEvent`.
- `kidProof()` (idempotent): no pinch / double-tap zoom / callout / selection / image drag / rubber-band / context menu /
  Ctrl-zoom / refresh keys.
- `holdButton(el, ms = 2000, onDone, onProgress(p))` → `off()`: the parent gate; a quick tap or sliding off does nothing.
