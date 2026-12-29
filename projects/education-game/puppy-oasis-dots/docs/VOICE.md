# Coco's Oasis Dots — Voice, language and input

Files: `game/js/i18n.js` (`OD.I18N`), `game/js/voice.js` (`OD.Voice`), `game/js/input.js` (`OD.Input`).
Test: `node tests/unit/i18n_voice.test.js` (≈ 32 000 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` key that `index.html` / `ui.js` / `main.js` use, 3 wordings per
instruction / frequent line, every prompt × value sweep, `p.seq` routing (first / next, numbers 1–12, letters), every name
kind × value (colours, shapes, sizes, animals, **pic** names, numbers 0–20, EN letters A–Z, Vietnamese letters), `words()`
matched back by the matcher, exact DESIGN / REQUIREMENT example lines, a sweep of every connect label / wrong pair / notYet /
reveal / alive line, four word bans — **koala / painting** (Kiki's world), **chalk / café / city** (Tobi's world), **star
camp** (Kiko's world: star map, star-thread, firefly, Glim, squirrel, owl, beanie, forest, mountain, camp / bản đồ sao, sợi
chỉ sao, đom đóm, sóc, cú, cắm trại, núi, "Cáo Coco"; "fennec fox" and "campfire" are allowed) and **dot** (no "dot" /
"chấm" in any line: every dot is a pebble — the title / logo "Oasis Dots" / "Nối Chấm Ốc Đảo" are the only exception) —
the static text of `index.html` + `manifest.webmanifest`, a **negative-word ban** (wrong, no, not, bad, mistake, oops, sorry …
/ sai, không đúng, chưa đúng, nhầm, không phải … — the only "not" allowed is "Not yet!" in `notYet`), no unfilled `{param}`,
speech text (`Coco` → `Cô Cô`, `Zip` → `Díp`, `meerkat` → `mia-cát`; no Latin name left in any Vietnamese TTS line), the
input layer (incl. coalesced moves), the parent gate, the voice queue / interrupt / unlock with a fake `speechSynthesis`, the
recognizer. Optional, failure-tolerant checks: when `pictures.js` loads, every template's `name` must have an EN + VI picture
name; when the NEW `content.js` (it mentions `p.seq`) loads, every `promptKey` + params + dot label + Talk question it makes
for ages 3–7 must render clean. A load error in those files (another engineer mid-rewrite) prints a NOTE, never a failure.

### What changed versus Kiko's Star Camp (29 Dec 2026)
- All text rewritten for **Coco the little puppy** (she/her, straw sun hat) at a **desert oasis**: title "Coco's Oasis Dots"
  / "Cún Coco Nối Chấm Ốc Đảo", logo "Coco's" / "Oasis Dots", "Cún Coco" / "Nối Chấm Ốc Đảo", home-screen name **"Coco's
  Dots"** (index.html `apple-mobile-web-app-title`, manifest `short_name` — lead), welcome introduces **Zip the dragonfly**
  ("chuồn chuồn Zip").
- Vocabulary: star → **pebble** ("Find the red pebble!" / "Bé tìm viên sỏi màu đỏ nhé!"), star-thread → **water stream**
  (vi **dòng nước**), star map → **tile wall** (vi **bức tường gạch men**), camp → **oasis** (vi **ốc đảo**); `dotPhrase`
  colour = "the red pebble" / "viên sỏi màu đỏ"; name kind `dots` = "three pebbles" / "ba viên sỏi"; the pen is "the shiny
  drop" / "giọt nước đang sáng"; `say.connect.any` "Plip!" / "Róc rách!". "Star" stays for the **shape**, the **score** and
  the starry winter sky. Talk count still says "balloons" (Talk time draws balloons, `spot: 'balloon'`).
- Weather (seasons, DESIGN §00): "Hello, spring flowers!" · "Sunny summer at the oasis!" · "Breezy autumn — the dates are
  ripe!" · "Brrr, a cool starry winter night!" / "Chào mùa xuân, hoa nở rồi!" · "Mùa hè nắng vàng ở ốc đảo!" · "Mùa thu gió
  mát, chà là chín rồi!" · "Brrr! Đêm mùa đông mát lạnh đầy sao!".
- Surprises — **keys kept**, words changed: `surprise.ladybug` / `bug.tap` = the **jerboa** on the arch ("Boing! A jerboa
  jump!" / "Tưng! Bạn chuột nhảy nhảy cao nè!"); `surprise.pigeon` / `pigeon.tap` = the **hoopoe** ("Hoop-hoop!" / "Húp húp!").
- Animals `OASIS_ANIMALS = camel, fennec, lizard, tortoise, meerkat, frog, duck, bird` (+ clues, words, `WORD_LIST`); bear,
  owl, deer, squirrel, rabbit removed (names, clues, words, PICS).
- Pictures: the oasis set `pic.tent, pyramid, pennant, watermelon, jeep, well, canoe, sailboat, balloon, kite, lantern,
  cactus, fish, palm, campfire, jug` + aliases (`palm_tree / date_palm → palm`, `desert_jeep → jeep`, `stone_well → well`,
  `clay_jug / water_jug / jar → jug`, `saguaro → cactus` …); **mountain, camper, cabin, backpack, pine, mug removed**.
  VI jeep = **"xe địa hình"** (not "xe jeep": TTS would say "díp" — the same sound as Zip).
- New: **`alive.pic.<id>`** — pictures with their own "alive" line, used by `sayAlive` before the kind lines: well "Splash!
  The well is full of water!", palm "Look, the palm tree is glowing!", cactus "Look, the cactus has a flower!", jug "Glug,
  glug! The jug is full of water!", pyramid "Twinkle! The sun shines on the pyramid!", tent, campfire. `alive.glow.thing`
  no longer says "Bye-bye" (glow pictures stay on the wall): "Look at the {thing}! So bright!".
- Part names (`name(lang, 'part', …)`) cover every `OD.PART_NAMES` entry plus the oasis parts (blocks, spare, rollbar,
  bucket, rim, arms, pot, fronds, dates, band, spout, dome, panes …).
- Speech: Vietnamese voices get **"Coco" → "Cô Cô"** (was "Ki Cô"), **"Zip" → "Díp"**, **"meerkat" → "mia-cát"**; the "Glim"
  rule is gone.
- voice.js / input.js: comments only.

### Earlier forks
Kiko's Star Camp (25 Dec 2026) re-themed Tobi's Chalk Dots (dot → star, the squirrel / owl surprises on the `ladybug` /
`pigeon` keys); Tobi's Chalk Dots (7 Dec 2026) turned Kiki Paints the City into connect-the-dots (`say.connect.*`, `wrong.seq`,
`notYet`, `dragCancel`, `close`, `reveal`, `p.seq` routing, name kind `pic`, coalesced input moves).

## 0. Wording principles (Coco)
- **Coco** is a cheerful little puppy (she/her) in a wide straw sun hat. EN "Coco" ("Coco the little puppy" in the welcome);
  VI titles "Cún Coco", lines "cún Coco" / "Coco". Her friend **Zip** the dragonfly (VI "chuồn chuồn Zip") hovers on the pen
  drop. **TTS**: English voices say "Coco" / "Zip" as written; Vietnamese voices get **"Cô Cô"** and **"Díp"**
  (`I18N.speech`) — the display text keeps "Coco" / "Zip".
- **Pebble vocabulary**: pebble / join / draw / water stream / tile wall / oasis — vi **viên sỏi / nối / vẽ / dòng nước /
  bức tường gạch men / ốc đảo**. Every prompt says what to find ("Find the red pebble!", "Where is two?"). Never "dot" /
  "chấm" in a line (tested; the game's name is the exception).
- **Classifiers**: animals "con lạc đà", "con cáo sa mạc", "con thằn lằn", "con rùa", "con cầy meerkat", shapes "hình tròn",
  letters "chữ B", numbers "số năm", pictures "cái lều", "kim tự tháp", "xe địa hình", "cái giếng", "cây xương rồng", "cây
  chà là", "cái bình gốm", "đống lửa trại", colours "viên sỏi màu đỏ".
- **Colours**: `name('vi','color','red')` = "màu đỏ"; VI lines put `{color}` after the noun ("viên sỏi {color}") and never
  write "màu {color}" (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong pebble names what was tapped, then the goal ("That’s the blue pebble. Let’s find the red
  pebble!"). Maths and the first-letter topic never give the answer away. `notYet`, `already`, `dragCancel` are not mistakes.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!"; water
  sounds "róc rách", "tõm", "tí tách".

## 1. API (`OD.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'camel'}`, `{pic:'tent'}`; objects `{kind,value}` / `{nameKind,nameValue}` → named / dot phrase |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, animal ({size}), word, pic, part, spot ({n}), clue, number, dots, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms for Talk-time (lower-case + no-diacritic forms, digits, "số năm", animal sounds) |
| `phrase(lang, thing)` | "the circle", "letter D", "small b", "number five", "2 + 3" · vi "hình tròn", "chữ D", "chữ b thường", "số năm" |
| `dotPhrase(lang, thing)` | a pebble dot for a sentence: "the red pebble", "the big star", "the red heart", "the camel", "number two", "small b", "the small one" · vi "viên sỏi màu đỏ", "hình ngôi sao to", "con lạc đà", "số hai", "chữ b thường", "cái nhỏ" |
| `sayConnect(lang, ev)` | `connect` → names the label (see 1.2) |
| `sayWrong(lang, ev)` | `wrong` → names the tapped pebble, then the goal (see 1.2) |
| `sayNotYet(lang, {want})` | "Not yet! First the red pebble." / "Từ từ nhé! Trước tiên là viên sỏi màu đỏ nè!" (no want → `notYet.any`) |
| `sayReveal(lang, ev \| name)` | "What is it? … It’s a palm tree!" / "Là gì đây? … Là cây chà là!" (reads `ev.name`, `ev.pic` or `ev.templateId`; unknown → `reveal.any`) |
| `sayAlive(lang, {kind, name \| templateId})` | `alive.pic.<id>` when the picture has one ("Splash! The well is full of water!"), else "Bye-bye, jeep! Beep beep!" / "Tạm biệt xe địa hình! Bíp bíp!"; kind only → "Beep beep! There it goes!" / float "Off it sails!"; unknown kind → `alive.any` |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`) |
| `talkWrong(lang, choice)` | missed Talk answer: "It is an oval! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `speech(lang, text)` | TTS text (Voice.say calls it): EN letter names ("letter D", "Big B / small b", "B is for", "starts with B", a lone capital before punctuation "Now C!" → "Now see!"), `+ − =`, `…` → a pause; VI "chữ B" → "chữ bờ", **"Coco" → "Cô Cô"**, **"Zip" → "Díp"**, **"meerkat" → "mia-cát"** |
| `picKey(v)`, `picName(lang, v)` (= `thingName`) | template id / name → pic key / name (`'date_palm'` → `palm` → "palm tree" / "cây chà là"; unknown → null / '') |
| `initialOf(lang, v)` | `{word, first}` ("ếch", "Ê"; "lạc đà", "L"; "cái lều", "C") |
| `setChild(name)`, `has`, `keys`, `raw` | `{child}` default for every `t()`; key checks |
| constants | `langs, TOPICS, OASIS_ANIMALS, SPOTS, PICS (=THINGS), PIC_ALIAS, PART_NAMES, ALIVE_KINDS, NAME_KINDS, PROMPTS, PARAMS, NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT` |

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
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)` then `t('weather.'+w)` — 0 spring "Hello, spring flowers!" · 1 summer "Sunny summer at the oasis!" · 2 autumn "Breezy autumn — the dates are ripe!" · 3 winter "Brrr, a cool starry winter night!" (vi "Chào mùa xuân, hoa nở rồi!" · "Mùa hè nắng vàng ở ốc đảo!" · "Mùa thu gió mát, chà là chín rồi!" · "Brrr! Đêm mùa đông mát lạnh đầy sao!") | interrupt, then queue |
| `round {surprise}` | `t('enter')` ("A new tile wall! Let’s join the pebbles!" / "Bức tường gạch men mới rồi! Mình cùng nối sỏi nhé!") — bubble only; `surprise:'ladybug'` (the jerboa) → `t('surprise.ladybug')` after the first prompt; the hoopoe (`pigeon`) announced when it glides in | bubble / queue |
| `ask {first, follow}` | `t(step.promptKey, Object.assign({first: e.first}, step.params))` — content already puts `first` / `start` in `p.seq` params. Seq rounds (`follow`): the count word of the connect just before rides along as ONE line, `I18N.joinLines(lang, count, prompt)` → "Three! … Now four!" / "Ba! … Giờ số bốn nè!", so the 2-line queue never drops a count word (a Coco tap repeats the prompt alone) | **prompt** (protected) |
| `dotPop`, `dragStart`, `lineDone`, `dust`, `puff`, `hop` | sound / particles only | — |
| `connect {label, n, total, last}` | `sayConnect(lang, ev2(e))` — "Red!", "Two!", "The camel!", "Big star!", "C!", "Small b!", "B is for bird!", "2 + 3 is five!", "Four is even!" (count rounds: just the number word) | seq rounds: held and said with the next prompt (see `ask`), the last one alone (queue); **interrupt** otherwise |
| `wrong {got, want}` | `sayWrong(lang, ev2(e))` — "That’s the blue pebble. Let’s find red!"-style; throttle 1.5 s | interrupt |
| `notYet` | `sayNotYet(lang, {want: target label or {nameKind, nameValue} of the step})` — throttle 2.5 s; not a mistake | interrupt |
| `already` | `t('already')` ("We joined that one already! Find the next pebble!") — throttle 2.5 s | queue, only when `canInterrupt()` |
| `dragCancel` | `t('dragCancel')` ("Draw the stream to a pebble!") — **once per round**, else silent | interrupt |
| `soft {offPen}` | a stroke that did not start on the pen drop and ended off the pebbles: `t('startAtPen')` ("Start at the shiny drop!" / "Bắt đầu từ giọt nước đang sáng nhé!") — **once per round**; other `soft` (a long press off the pebbles): a pat sound only | interrupt |
| `stepDone` | sound only (the connect line already named it) | — |
| `close` | `t('close')` ("Let’s close it up!") — **bubble only, not spoken** (the last count word finishes; the reveal line follows) | — |
| `reveal {name}` | `sayReveal(lang, e)` ("What is it? … It’s a cactus!" / "Là gì đây? … Là cây xương rồng!") | interrupt (the closing moment) |
| `alive {kind}` | `sayAlive(lang, {kind, name: round.name})` ("Bye-bye, jeep! Beep beep!", "Splash! The well is full of water!") | queue |
| `roundDone {stars}` | `t('great')` only on the chapter's last 3★ picture | queue |
| `hint` | `t('hint')` ("This one! Tap the glowing pebble." / "Chuồn chuồn Zip giúp bé nhé! Viên sỏi này nè!") | queue (after the feedback line) |
| `assist` | sound only | — |
| `idle` | `t('idle') + ' ' + current prompt` (≤ 4×) | queue |
| `pokeCoco` | repeat the prompt word for word | prompt |
| `pigeon` / `pigeonTap` (the **hoopoe**) | `t('surprise.pigeon')` ("Look! A hoopoe is gliding in!") / `t('pigeon.tap')` ("Hoop-hoop!" / "Húp húp!") | queue / interrupt-if-allowed |
| `ladybug` / `bugTap` (the **jerboa**) | `t('surprise.ladybug')` ("Look! A jerboa on the arch!") / `t('bug.tap')` ("Boing! A jerboa jump!" / "Tưng! Bạn chuột nhảy nhảy cao nè!") | queue / interrupt-if-allowed |
| `talk` / `talkAsk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, choice)` | prompt / interrupt |
| `sessionDone {stars}` | `t('party')`, `t('session.done', {stars})` | interrupt, queue |

Rule of thumb: **feedback interrupts** (connect in pick mode, wrong, notYet, dragCancel, reveal), **praise and hints queue**
(great, hint, alive), **count words ride with the next prompt**, **prompts are protected** (never cut off by praise / hints).

### 1.3 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic, done, stars, chapter {n},
  allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay, listening, tapCoco, tapHint
  ("Tap the next pebble, or draw a water stream to it"), skip, gallery, langName.en, langName.vi`.
- **topic.\***: colors "Colour Pebbles" / "Sỏi màu sắc", shapes "Shape Pebbles" / "Sỏi hình khối", size "Big and Small",
  count "Count the Pebbles" / "Đếm và nối sỏi", animals "Desert Animals" / "Các con vật sa mạc", letters "ABC Pebbles" /
  "Nối sỏi chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3**, **enter**.
- **Prompts** (3 wordings; required params → else the fallback):
  `p.colors {color}` · `p.shapes {shape, color?}` · `p.size {size, shape}` (→ `p.sizeOne {size}`) · `p.animals {animal}`
  (+ derived `{clue}`) · `p.lower {letter, small?}` · `p.initial {word, letter?}` (never says the letter; `word` = an
  animal id, a picture id or the language's word) · `p.add {a, b}` · `p.sub {a, b}` · `p.oddeven {parity}` ·
  **`p.seq {kind 'number'|'letter', value, first?, start?}`** → routed to `p.seq` ("Now three!"), `p.seq.first`
  ("Start at one! Where is two?"), `p.seq.letter` ("Now C!"), `p.seq.letterFirst` ("A, then … B! Where is B?"); `start`
  defaults to value − 1 / the letter before. Anything else / missing → `p.any`.
- **Clues** `clue.<animal>` (OASIS_ANIMALS): camel "Who has a hump?" / "Ai có cái bướu trên lưng?", fennec "Who has super
  big ears?" / "Ai có đôi tai to thật to?", lizard "Who loves to sunbathe on a warm rock?" / "Ai thích nằm phơi nắng trên tảng
  đá?", tortoise "Who carries a house on its back?" / "Ai cõng nhà trên lưng?", meerkat "Who stands up tall to look around?" /
  "Ai đứng thẳng lên để nhìn quanh?", frog ribbit / ộp ộp, duck quack quack / cạp cạp, bird tweet tweet / chíp chíp.
- **Connect**: `say.connect.color {color}`, `.shape {shape, color?, size?}`, `.animal {animal}`, `.letter {letter}`,
  `.lower {letter}`, `.initial {letter, word}`, `.sum {expr, ans}`, `.parity {num, parity}`, `.any`; numbers use `count.N`.
- **Feedback**: `wrong.dot {got, want}`, `wrong.seq {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`,
  `wrong.initial {letter, word}`, `wrong.any`, `notYet {want}` (+ `.any`), `already`, `dragCancel`, `startAtPen`, `close`,
  `reveal {pic}` (+ `.any`), `alive.{drive, hop, fly, float, glow}` (+ `.thing {thing}`), `alive.any`,
  `alive.pic.{well, palm, cactus, jug, pyramid, tent, campfire}`.
- **Surprises** (key names kept from the fork): `surprise.pigeon`, `pigeon.tap` = the hoopoe; `surprise.ladybug`, `bug.tap` = the jerboa.
- **Praise / help**: `praise`, `great {child}`, `party`, `hint`, `idle`, `session.done {stars}`, `count.0..20`.
- **Talk**: `talk.intro, talk.right, talk.<topic>` (11) + `talk.*Any`, `talk.calc`, `talk.sizeOne`,
  `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`. Questions never contain the answer.

### 1.4 Names
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ … |
| shape | circle, square, triangle, star, heart, rectangle, diamond, oval | hình tròn, hình vuông, hình tam giác, hình ngôi sao, hình trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| size | big, small | to, nhỏ |
| animal | camel, fennec fox, lizard, tortoise, meerkat, frog, duck, bird | con lạc đà, con cáo sa mạc, con thằn lằn, con rùa, con cầy meerkat (TTS "mia-cát"), con ếch, con vịt, con chim (word: lạc đà, cáo sa mạc, thằn lằn, rùa, cầy meerkat, ếch, vịt, chim) |
| pic — oasis set | tent, pyramid, flag (`pennant`), watermelon, jeep, well, canoe, sailboat, hot-air balloon, kite, lantern, cactus, fish, palm tree, campfire, clay jug | cái lều, kim tự tháp, lá cờ, miếng dưa hấu, xe địa hình, cái giếng, chiếc xuồng, thuyền buồm, khinh khí cầu, con diều, cái đèn lồng, cây xương rồng, con cá, cây chà là, đống lửa trại, cái bình gốm |
| pic — others (≈ 60 in `PICS`) | camel, fennec fox, lizard, dragonfly, puppy, jerboa, hoopoe, dates, pebble, shell, moon, star, flower, boat, car … + forked names that may still be templates (bus, taxi, fire truck, shop …) | con lạc đà, con cáo sa mạc, con thằn lằn, con chuồn chuồn, chú cún, con chuột nhảy, con chim đầu rìu, chùm chà là, viên sỏi, vỏ ốc, mặt trăng, ngôi sao, bông hoa, con thuyền, xe ô tô … |
| number | zero … twenty | không … hai mươi |
| letter | A–Z (speech: ay, bee, see …) | kindergarten phonics: a, bờ, cờ, dờ, đờ, e, ê, gờ, hờ, i, ca, lờ, mờ, nờ, o, ô, ơ, pờ, quờ, rờ, sờ, tờ, u, ư, vờ, xờ, i dài |
Accepted spoken forms for the oasis pictures (`words(lang, 'pic', v)`, + every no-diacritic form): tent "tents, desert
tent" / "lều, lều trại, túp lều"; pyramid "pyramids" / "kim tự tháp, tháp"; pennant "flag" / "cờ, cờ đuôi nheo"; jeep "car,
truck, safari car" / "xe jeep, xe jíp, xe díp, ô tô, xe hơi"; well "water well, wishing well" / "giếng, giếng nước"; canoe
"kayak, boat" / "xuồng, thuyền"; lantern "lamp, light" / "đèn lồng, đèn"; cactus "cacti" / "xương rồng, cây gai"; palm
"palm, tree, date palm, coconut tree" / "chà là, cây cọ, cây dừa, cây"; campfire "fire, bonfire" / "lửa trại, đống lửa,
lửa"; jug "clay jug, water jug, jar, pot, vase" / "bình gốm, cái bình, bình nước, cái vò, cái lu". Animals also accept
their sounds and kid words: "hump, dromedary", "fox, desert fox, big ears", "gecko", "turtle", "meer cat" / "lạc đà con",
"con cáo, cáo tai to", "tắc kè, kỳ nhông, rắn mối", "rùa cạn", "mia cát, con cầy".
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
- Coco: **rate 0.9, pitch 1.2** (a small bright puppy; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese tones).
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

### 3.1 Current iOS notes (29 Dec 2026) — for the oasis text; NOT yet verified on a device
- All notes above still hold (nothing in voice.js / input.js changed). The points below are design reasons and things to
  listen for in the next on-device check (iPhone + iPad, Samantha + Linh); update this list with what you actually hear.
- **"Coco" in Vietnamese** is now sent as **"Cô Cô"** (DESIGN §00; the fox game used "Ki Cô"). Two level syllables keep it
  soft and puppy-like; the display text stays "Coco" / "Cún Coco". If Linh stresses it oddly, try "Cô-cô" (one hyphenated word).
- **"Zip" in Vietnamese** is sent as **"Díp"**: a vi voice reads a Latin "Z" as "dét" or spells the word. The VI jeep is
  therefore **"xe địa hình"**, never "xe jeep" (it would also be read "díp" and sound like the dragonfly).
- **"meerkat"**: the screen says "con cầy meerkat" (the word kids see in books); TTS gets **"con cầy mia-cát"**. Listen
  for whether Linh reads the hyphen as a pause; if so, change the rule to "mia cát".
- **"Hoop-hoop!" / "Húp húp!"** (the hoopoe tap) and **"Boing!" / "Tưng!"** (the jerboa) are short lines of their own so they
  are not swallowed inside a longer sentence; keep the hyphen in English ("Hoophoop" may be read as one word).
- New Vietnamese words to listen for at rate 0.9: "viên sỏi", "dòng nước", "bức tường gạch men", "ốc đảo", "chuồn chuồn",
  "chà là", "kim tự tháp", "xương rồng", "bình gốm", "chim đầu rìu", "chuột nhảy", "thằn lằn", "róc rách". If any tone
  smears, slow that line only with `say(text, {rate: 0.85})`, not the global RATE.
- English: "fennec fox" and "tortoise" are the two words a 4-year-old may not know — the clues ("super big ears", "carries a
  house on its back") carry the meaning; Talk time also accepts "fox" and "turtle".
- **Recognizer**: children may say "turtle" for the tortoise, "fox" for the fennec, "cây dừa" / "cây cọ" for the palm,
  "tắc kè" for the lizard — all accepted; the matcher also strips diacritics ("xuong rong", "binh gom").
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
