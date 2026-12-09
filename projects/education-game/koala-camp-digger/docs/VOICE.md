# Lala's Little Digger — Voice, language and input

Files: `game/js/i18n.js` (`KD.I18N`), `game/js/voice.js` (`KD.Voice`), `game/js/input.js` (`KD.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 23 100 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` key that `index.html` / `ui.js` / `main.js` use, every line key main.js
may speak (incl. the new `drive`, `dump`, `honk`, `ride` and the aliases `slide`, `lift`, `grow`, `flags`, `say.scoop`),
3 wordings per instruction, Vietnamese lines carry diacritics and are NFC, every prompt × colour / shape / size × kind ×
animal / n 1–12 ("1 pinecone", "3 pinecones"), every name kind × value (DESIGN §6), the DESIGN §5.1 initials,
`thingPhrase` for every thing kind, the **old kind names** (bucket / tile / shell / tablet) still naming the new things,
no `màu màu`, no unfilled `{param}`, no "a orange" / "a owl", a negative-word ban, an **old-theme ban** (no sand dune /
dune / oasis / camel / whirlwind / carpet / fennec / desert / palm / dates / tortoise / lizard / goat / meerkat / dove /
bucket / tile / shell / tablet / seasons, no đụn / ốc đảo / lạc đà / thảm bay / Cáo Lala / sa mạc / chà là / cây cọ /
thằn lằn / vù vù / cầy / chipmunk / bồ câu / viên gạch / vỏ sò / tấm đá / mùa … / xô / dê / rùa in any line; the task's
grep list `sand dune, oasis, camel, whirlwind, carpet, đụn, ốc đảo, lạc đà, thảm bay, Cáo Lala, fennec` is absent from the
three source files — `'oasis'` only as the quoted key main.js calls), `words()` matched back by the matcher (incl. "gấu"
vs "gấu mèo"), exact `sayFound / sayWrong / sayCountDone` lines plus a sweep of every thing × topic, every Talk choice
kind, garbage events, speech text (vi "Lala" → "La La", vi "Koala" → "gấu túi"), the input layer (fake DOM, every move
forwarded), parent hold gate, voice queue / interrupt / unlock / volume with a fake `speechSynthesis`, recognizer.
The test also loads the real `content.js` and renders every `promptKey` / Talk key + params, the found line of every
target mound and the wrong line of every other mound that `makeRound` / `makeTalk` produce for ages 3–7 in EN + VI.
The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from the sister games; the wording is new.

## 0. Wording principles (Lala)
- **Lala** is a cheerful **baby koala** camping by a mountain lake with her little wooden toy digger. EN "Lala" ("I am
  Lala the baby koala"); VI lines say "Lala", the titles **"Koala Lala"**, the welcome "Mình là **gấu túi** Lala" (gấu
  túi = the Vietnamese name of the koala). Title "Lala’s Little Digger" / "Máy Xúc Nhỏ Của Koala Lala"; logo lines
  "Lala’s" / "Little Digger", "Koala Lala" / "Máy Xúc Nhỏ".
- **TTS of "Lala" — Vietnamese speech says "La La"; English keeps "Lala".** vi-VN voices (Linh, Google Tiếng Việt,
  HoaiMy) see one unknown Latin word and rush it or spell it; "La La" is two ordinary level-tone syllables every
  Vietnamese voice reads evenly. **Space, not hyphen** (a hyphen makes some voices pause oddly or say "gạch ngang"). Only
  the whole word is rewritten (`Lalaa` stays); the screen always shows "Lala". `speech('vi')` (`RE_LALA`), so every
  `Voice.say` gets it.
- **TTS of "Koala"** (only in the VI title, which main does not speak): `speech('vi')` sends **"gấu túi"** (`RE_KOALA`).
  A vi voice reads "Koala" letter by letter or "ko-oa-la"; a phonetic "cô a la" would sound like "Miss A La".
- **Chipmunk / robin in Vietnamese**: **"chú sóc chuột"** and **"chim cổ đỏ"** — plain Vietnamese words, no TTS rewrite
  (the old "chipmunk → mia cát" rule is gone).
- **Dig vocabulary**: tap / dig / scoop / Ta-da! / Beep beep! — vi **chạm / đào / xúc / Tèn ten! / Bíp bíp!**. Sand pile =
  **"đống cát"**, digger = **"máy xúc"**. ONE tap is the core gesture ("Tap the sand — the digger will dig!", "Bé chạm vào
  đống cát nào — máy xúc sẽ đào!"); no line asks the child to rub. Never "đổ cát" for the dump ("đổ" is in the negative-
  word ban — it also means "to fall over"); the dump line says "hất cát" / "cát qua bên kia".
- **Things with classifiers** (DESIGN §6): mug **"cái cốc"** (EN "mug"), badge **"huy hiệu"** (+ shape: "huy hiệu hình
  tam giác", "huy hiệu hình ngôi sao"), pinecone **"quả thông"**, toys "con gấu / con hươu / con cáo / con thỏ / con cú /
  con nhím / con gấu mèo / con hải ly", the toy itself "thú bông", sign **"tấm biển"** (EN "trail sign"; named by its
  text: "chữ B", "số năm"). Shape names keep "hình" for star / heart so "huy hiệu hình …" reads as a shape badge.
- **Counting noun**: EN "pinecone" / "pinecones" ("Dig up 3 pinecones!", "One pinecone! Hooray!", "How many
  pinecones?"); VI "quả thông" both ways. Derived param **`{cones}`** (`{shells}` is kept as an alias with the same text).
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("cái cốc {color}"
  → "cái cốc màu đỏ") and **never write "màu {color}"** (tested). The bare form (`hue`, `{bare:true}`) is "đỏ".
- **Never negative**: a wrong dig names what was dug, then the goal ("That’s a blue mug. Let’s find the red one!" / "Đây
  là cái cốc màu xanh dương. Mình tìm cái cốc màu đỏ nhé!"). Maths never gives the answer away. `already`, `busy`,
  `sandTap`, `soft` are not mistakes. Tested ban: no / not / wrong / bad / fail / mistake / oops / fall / sorry … and sai /
  dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ / ngã / không phải / nhầm.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".
- **Initials (age 6–7, DESIGN §5.1)**: EN bear B, deer D, fox F, rabbit R, owl O, hedgehog H, raccoon R, beaver B; VI words
  without classifier gấu G, hươu H, cáo C, thỏ T, cú C, nhím N, gấu mèo G, hải ly H (never a tone mark). Shared initials
  (EN B, R; VI G, H, C) → content.js keeps the initials in one round distinct per language.

## 1. API (`KD.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'deer'}`, `{kind:'cone'}`, `{n:3}`; objects `{kind,value}` / `{nameKind,nameValue}` are named / phrased |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Find the red mug!" (`p.next` + prompt) for the 2nd step |
| `sayFound(lang, {thing, topic, params, count?}, rng?)` | `found` → mug "A red mug — hooray!" / "Cái cốc màu đỏ — hoan hô!"; badge "The star badge!" (shapes5: "The blue star!"); toy "The deer! Hello!" / "Con hươu! Chào bạn!"; cone "A pinecone! Hooray!", size "The big pinecone! Hooray!"; sign "Letter B! Super!", "Small b!", "Five! Super!"; topic `initial` "B is for bear!" / "Chữ H, hải ly!"; `oddeven` "Seven is odd!"; `add`/`sub` with `params {a,b}` "Five! 2 + 3 is five!"; **count** (`count {i,n}`) → just "Three!". Also accepts a bare thing |
| `sayWrong(lang, {thing, got, want, topic, params}, rng?)` | "That’s a blue mug. Let’s find the red one!", "That’s a circle. Let’s find the triangle!", shapes5 "That’s a red star. Let’s find the blue star!", "That’s the small pinecone. Let’s find the big one!", "That’s an owl. Let’s find the bear!", "That’s letter D. Let’s find letter B!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "Beaver starts with B! Let’s look again!" / "Cáo bắt đầu bằng chữ C! Mình tìm lại nhé!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountDone(lang, n, rng?)` | "Three pinecones! Hooray!" / "Ba quả thông! Hoan hô!" (at `stepDone` of a count step) |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | "It is blue! Good try!", "It is an oval! Good try!", "It is the raccoon! Good try!", "It is the big one! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing:{kind…}, value}` (mug/blob → colour, badge → shape, toy → animal, number/dots → number, letter, size, cone → "pinecone"/"quả thông") — pass as `Voice.listen({choices:[{id, words}]})` |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, animal ({size}), word, thing, number, dots, letter, text, sum, diff, parity`; a thing kind as `kind` (`name(l,'cone',…)`) → the thing noun |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers) |
| `thingPhrase(lang, thing, {art, color, size, bare, noTile/noBadge})` | "a red mug", "the star badge", "the big pinecone", "the deer", "an owl" / "cái cốc màu đỏ", "huy hiệu hình ngôi sao", "quả thông to", "con hươu". `noBadge` (= `noTile`): "the blue star" without "badge" |
| `phrase(lang, {nameKind, nameValue, kind?})` | "the circle", "the small pinecone", "letter D", "small b", "number five", "2 + 3", `{nameKind:'cone'}` → "the pinecone" · vi "hình tròn", "quả thông nhỏ", "chữ D", "chữ b thường", "số năm" |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "B is for" → "bee is for", "starts with G" → "jee"), + − =, " — " → ", ", "…" → ".", vi "chữ B" → "chữ bờ", **vi "Lala" → "La La"**, **vi "Koala" → "gấu túi"**; EN unchanged |
| `initialOf(lang, animal)` | `{word, first}` ("hải ly", "H") |
| `kindOf(kind)` | canonical thing kind; old names mapped (`KIND_ALIAS`: bucket → mug, tile → badge, shell → cone, tablet → sign) |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS (bear, deer, fox, rabbit, owl, hedgehog, raccoon, beaver), THING_KINDS (mug, badge, cone, toy, sign), KIND_ALIAS, NAME_KINDS, PROMPTS, PARAMS, NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

**Renamed versus Lala's Oasis Dig** (all old names still work): thing kinds bucket/tile/shell/tablet → **mug/badge/cone/sign**
(`kindOf` maps them; `{nameKind:'shell'}` → the pinecone); `found.bucket/tile/shell` → **`found.mug/badge/cone`** (old keys
kept as aliases); derived param `{shells}` → **`{cones}`** (both filled); option `noTile` → `noBadge` (both accepted).
**New keys**: `drive`, `dump`, `honk`, `ride`. **Alias keys** (same lines): `slide` = `ride` ("Beep beep!" — main already
speaks `t('slide')`-style keys on the take-off), `lift` = `fountain` ("Ta-da!"), `grow` = `oasis` (the sapling),
`flags` = `fly`, `say.scoop` = `scoop`. `pounce` / `popOut` now mean "Lala sits on the digger roof" / "hops back home".

### 1.1 Event fields the helpers read (main passes the world event, plus what it knows)
- **`found {id, thing, count?}`** — pass `{...e, topic: world.topic, params: step.params}`.
- **`wrong {id, kind:'thing', got, want, streak}`** — pass `{...e, thing: mound.thing, topic: world.topic, params:
  step.params}`. Without `thing` the line falls back to bare names ("That’s blue. Let’s find red!").

### 1.2 World event → line (DESIGN §5.2) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *feedback interrupts* unless the prompt is still protected;
*round-done praise and hints queue*; *count words queue* (no interrupt, ≤ 2 waiting); *skip a new praise if one started
< 1.2 s ago*. Speech is disabled for `speed > 1` (log only). **The digger makes several events per second (`drive`,
`scoop`, `dump`, `clodLand`) — none of them may speak more than the rules below say.** The "rare" lines (`drive`,
`scoop`, `dump`, `fountain`, `fly`, `oasis`, `ride`/`slide`, `pounce`, `popOut`, `honk`) are flavour: only ever
*queued* when nothing is speaking or waiting, at most once per chapter each (the ride lines: ~1 round in 2), and dropped
rather than delaying a prompt or feedback. **Never speak `honk` and `ride` in the same round** (both are "Beep beep!" —
the honk sound is the synth toy horn; the voice line is optional).

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` — 0 "Good morning, mountains!", 1 "Noon — the sun is high!", 2 "Sunset — the sky is orange!", 3 "Night at the camp — look at the stars!" | interrupt (new chapter), weather queued (not in chapter 1) |
| `round {round, surprise}` | `t('enter')` "New sand piles!" / "Đống cát mới nè!" — bubble; spoken only when no prompt follows within ~1 s | queue; dropped when the `ask` comes |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first})` | **protected prompt** (`speakPrompt`, `{priority: true}`) |
| `tapDemo` (first-round hint hand taps once) | `t('rub')` = the **tap hint** "Tap the sand — the digger will dig!" / "Bé chạm vào đống cát nào — máy xúc sẽ đào!" | queued after the prompt |
| `dig {id, again, assist}` | optional: no tap ~6 s after the first prompt of the session → queue `t('rub')` once | queue, low priority |
| **`drive {from, to}`** (NEW — the digger starts driving to a mound) | `t('drive')` "Brrm, brrm! Here comes the digger!" / "Bừm bừm! Máy xúc tới rồi!" — **only the very first drive of the session**, never while the prompt is protected | queue, low priority (drop if anything waits) |
| `scoop {id, i, n}` (one bite) | `t('scoop')` "Dig, dig!" / "Xúc, xúc!" **only** on the first bite of the first dig of a chapter (and not if `drive` was just said) | queue, low priority |
| **`dump {x, y}`** (NEW — the bucket throws the clod out) | `t('dump')` "Flump! Sand over there!" / "Bụp! Cát qua bên kia nè!" — **at most once per session** (e.g. the 2nd dig), only if idle; otherwise sound only ("flump") | queue, low priority |
| `clodLand`, `puff`, `fling`, `sandLand`, `sandTap`, `soft`, `busy` | — (sound / sand puffs only; `t('busy')` exists for the bubble if wanted) | |
| `reveal {id, thing}` | — (the "pop" sound; the line comes with `found` / `wrong`) | |
| `found {id, thing, count?}` | `sayFound(lang, {...e, topic, params})`; count steps → "One!", "Two!" … | interrupt (feedback); **count words queue** |
| `fountain {id, x, y, h}` (kept name = **lift**: the bucket raises the find) | `t('fountain')` (= `t('lift')`) "Ta-da!" / "Tèn ten!" — **rarely**: first right find of a chapter, never in a count step, only if nothing is speaking or waiting (the found line usually is — then drop it) | queue, low priority |
| `hop {id, float, slot}` (the find floats to the bunting) | `t('fly')` "Up on the flags!" / "Treo lên dây cờ nào!" — rarely: last step of a round, once per chapter, only if idle | queue, low priority |
| `oasis {id, x, y}` (kept name = **grow**: the sapling pops up) | `t('oasis')` (= `t('grow')`) "Look, a little pine tree!" / "Nhìn kìa, một cây thông nhỏ!" — once per session (e.g. after the 4th find), only if idle | queue, low priority |
| `shelved {id, slot}` | — (peg "click" + chime) | |
| `stepDone {step}` | count step: `sayCountDone(lang, step.need)` "Three pinecones! Hooray!"; otherwise nothing | queue |
| `wrong {…}` | `sayWrong(lang, {...e, thing, topic, params})`; after the 2nd miss the hint follows | interrupt unless the prompt is protected |
| `already {id}` | `t('already')` (not a mistake) | queue, skip if the same line < 3 s ago |
| `pokeBun` (tap on Lala) | repeat the current prompt | interrupt |
| `hint {id}` / `assist` | `t('hint')` | **queue** |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` | queue |
| `chipmunk` / `chipmunkTap` | `t('surprise.chipmunk')` "Look! A little chipmunk!" / "Nhìn kìa! Chú sóc chuột nhỏ!"; `t('chipmunk.tap')` | queue / interrupt (tap feedback), never over a protected prompt |
| `robin` / `robinTap` | `t('surprise.robin')` "Look up! A little robin!" / "Nhìn lên kìa! Bạn chim cổ đỏ!"; `t('robin.tap')` "Wheee! A loop-the-loop!" | same |
| `roundDone {round, stars, misses}` | `t('great')` (0 misses) or `t('praise')` | **queue**; skip if a praise started < 1.2 s ago |
| `slide` (round-end take-off: Lala hops towards the digger) | `t('ride')` (= `t('slide')`) "Beep beep!" / "Bíp bíp!" — every 2nd round, after the praise, only if idle | queue, low priority |
| `pounce {x, y}` (Lala sat down on the digger roof) | `t('pounce')` "Hop! Up on the digger!" / "Hấp! Lala ngồi lên máy xúc!" — only on rounds where `ride` was NOT spoken | queue, low priority |
| **`honk {x, y}`** (NEW, × 2 during the wheelie) | sound only (two toy-horn notes). `t('honk')` "Beep beep!" / "Bíp bíp!" exists for a round where neither `ride` nor `pounce` spoke | queue, low priority (drop if busy) |
| `popOut {x, y}` (hop back home) | `t('popOut')` "Hop! Back home!" / "Hấp! Lala về chỗ rồi!" — rarely (~1 round in 4), only if idle and nothing else of the party spoke | queue, low priority |
| `shelfLeave` (chapter end) | — | |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | interrupt; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` | queue |
| `sessionDone {stars}` | `t('party')` "Look at our camp flags!", then `t('session.done', {stars})` | interrupt, then queue |

**main.js today** (from the base) speaks `T('pounce')` on the `slide` event — that still works (pounce = "Hop! Up on the
digger!"), but the DESIGN line for the take-off is `T('ride')` "Beep beep!" and `pounce` belongs on the `pounce` event.

### 1.3 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice ("Lala’s voice" / "Giọng của
  Lala"), mic, done, stars, chapter {n}, allDone {stars}, welcome ({child}: "Hi Mai! I am Lala the baby koala. Let’s dig
  with my little digger!" / "Chào bé Mai! Mình là gấu túi Lala. Mình cùng lái máy xúc đào cát nhé!"), micUnsupported,
  micDenied, voiceMissing, tapOrSay, listening ("Lala is listening…"), tapLala, tapHint ("Tap a sand pile to dig" / "Bé chạm
  vào đống cát để đào nhé"), skip, gallery ("Our camp treasures"), langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colourful Mugs" / "Cốc sắc màu", shapes "Shape Badges" / "Huy hiệu hình khối",
  size "Big and Small" / "To và nhỏ", count "Counting Pinecones" / "Đếm quả thông", animals "Forest Friends" / "Bạn thú
  trong rừng", letters "Letter Signs" / "Biển chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3** (morning, noon, sunset, night): "Good morning, mountains!" / "Chào buổi sáng, núi ơi!", "Noon — the sun
  is high!" / "Buổi trưa — ông mặt trời lên cao rồi!", "Sunset — the sky is orange!" / "Hoàng hôn — bầu trời màu cam rồi!",
  "Night at the camp — look at the stars!" / "Đêm ở khu cắm trại — nhìn kìa, bao nhiêu là sao!".
- **Prompts** (3 wordings; required params → else the fallback): `p.colors {color}` "Find the {color} mug!" / "Bé ơi, tìm
  cái cốc {color} nhé!", `p.shapes {shape}` "Dig up the {shape} badge!" / "Bé ơi, đào huy hiệu {shape} nhé!", `p.shapes5
  {shape, color}` (→ `p.shapes`), `p.size {size, kind}` (kind = cone / mug / badge / toy; toy + `{animal}` names the animal;
  → `p.sizeAny {size}`), `p.animals {animal}` "Where is the {animal}?", `p.count {n}` "Dig up {n} {cones}!" / "Bé ơi, đào
  {n} {cones} nhé!", `p.letters {letter}`, `p.lower {letter}`, `p.initial {letter}`, `p.add {a, b}`, `p.sub {a, b}`,
  `p.oddeven {parity}`; `p.any`; `p.next` ("Next one!" / "Tiếp nào!").
- **Lines**: `rub` (tap hint), `drive`, `scoop`, `dump`, `fountain` (lift), `oasis` (grow), `fly` (flags), `ride`, `honk`,
  `pounce`, `popOut`; aliases `slide`, `lift`, `grow`, `flags`, `say.scoop`; `found.{mug, badge, cone, toy} {thing}`
  (+ aliases `found.bucket/tile/shell`), `found.label {label}`, `found.parity`, `found.initial`, `found.sum`, `found.any`,
  `countDone {n}` (`{num} {cones}`), `wrong.thing {got, want}`, `wrong.math`, `wrong.parity`, `wrong.initial`, `wrong.any`,
  `already`, `busy`, `stepDone`, `enter`, `surprise.chipmunk`, `chipmunk.tap`, `surprise.robin`, `robin.tap`, `hint`,
  `idle`, `praise`, `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors` "What colour is
  this mug?" / "Cái cốc này màu gì nhỉ?" (a mug is shown), `talk.colorsWhich {color}` "Which mug is red?"; `talk.shapes
  {shape}` "Which badge is the triangle?" (→ `talk.shapesAny` "What shape is this badge?"); `talk.size {size, kind}`
  "Which pinecone is small?"; `talk.count` "How many pinecones?" / "Có mấy quả thông nào?" (never says n); `talk.animals
  {animal}` "Where is the deer?" (→ `talk.animalsAny` "Who is this?" / "Đây là con gì nhỉ?"); `talk.letters`,
  `talk.lower`, `talk.initial`, `talk.add / talk.sub`, `talk.oddeven`; `talk.wrong(.a, .animal, .size, .letter, .small,
  .number, .any)`.

### 1.4 Names (DESIGN §6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, hình ngôi sao, hình trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| animal | bear, deer, fox, rabbit, owl, hedgehog, raccoon, beaver (+size "big bear") | con gấu, con hươu, con cáo, con thỏ, con cú, con nhím, con gấu mèo, con hải ly (+size "con gấu to") |
| word (initial) | as animal: B D F R O H R B | gấu G, hươu H, cáo C, thỏ T, cú C, nhím N, gấu mèo G, hải ly H |
| thing | mug, badge, pinecone, toy, trail sign | cái cốc, huy hiệu, quả thông, thú bông, tấm biển |
| size | big, small | to, nhỏ |
Spoken extras (`words`): "teddy bear", "fawn"/"baby deer", "foxy", "bunny"/"hare", "hoot", "hedge hog", "racoon"/"trash
panda", "beever" … / "gấu nâu", "gấu bông" (bear), "con nai"/"nai" (deer), "thỏ trắng", "cú mèo" (owl), "gấu trúc mỹ"
(raccoon), "hải li" (beaver); things "cup", "pine cone", "patch", "signpost" / "cốc", "cái ly", "trái thông", "phù hiệu",
"tấm bảng". **"gấu" vs "gấu mèo"**: both are forms (bear / raccoon); the matcher scores the longer form higher, so "con gấu
mèo" → raccoon and "con gấu" → bear (tested both ways, with and without diacritics). "xanh" alone is ambiguous (no
match), "con" alone matches nothing. Vietnamese letter names use kindergarten phonics: b → bờ, c → cờ, k → ca, y → i dài …

## 2. Voice (`KD.Voice`) — unchanged proven engine
`init({lang, enabled})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `KD.debug.voiceLog`, also when muted), `spoken(lang, text)`, `RATE` 0.9 / `PITCH` 1.25,
`canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null, transcript, reason?}>`,
`stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox …) −60. Lists are read
  at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Lala: **rate 0.9, pitch 1.25** (a cheerful baby koala: small and bright; above ≈ 1.3 iOS voices go robotic, rate < 0.85
  smears Vietnamese tones).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting). TTS loudness itself is the
  phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s);
  page hidden → stop. Before `unlock()` only the newest line is kept.

## 3. iOS / Safari findings (re-checked 9 Dec 2026 — nothing new since the 30 Nov check)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, WebKit-only; W3C Audio Session draft) — `Audio.unlock()` (lead)
  sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards.
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale").
- **Vietnamese voice "Linh"**: built into iOS/iPadOS (vi-VN), so `getVoices()` lists it even when nothing was downloaded;
  `voice.js` sets `utterance.voice` by name. Better voice: **Settings › Accessibility › Spoken Content › Voices ›
  Vietnamese**. iOS 26: the voice chosen in Spoken Content is ignored by web speech and downloaded Enhanced voices are often
  missing from `getVoices()` — we never rely on the default voice. `hasVoice('vi') === false` → show `ui.voiceMissing`.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled and is
  **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed` turns it off for the session.
  Vietnamese recognition returns words often without diacritics or with the wrong tone — the matcher compares stripped forms.
  The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a fresh recognizer per
  `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).

## 4. Input (`KD.Input`) — one finger: TAP (and optional circling)
```js
const detach = KD.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px
  down:   (x, y, ev) => world.pointerDown(x, y),
  move:   (x, y, ev) => world.pointerMove(x, y),  // EVERY move of the active finger, unthrottled
  up:     (x, y, ev) => world.pointerUp(x, y),   // the world judges the tap AT RELEASE; a press that dragged is never a tap
  cancel: ()         => world.cancelDrag(),
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Callbacks receive two NUMBERS `(x, y)` in logical px, then the raw event — never a point object.** Non-finite points are
dropped; an `up` without a mappable point becomes `cancel()`. **Unchanged engine** (only comments changed): the one-tap
digger needs nothing new — the tap reaches the world only through `KD.Input` (down + up) and **tap-vs-drag is judged by
the world at release** (a press that moved beyond the slop or lasted long is `soft`, never a dig).
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**), every `pointermove` of that finger reaches `move`, `up` arrives exactly once — also when lifted
  outside the canvas / over the HUD (capture + window fallback, no double delivery).
- **Extra fingers are ignored**. Recovery when the active finger is known to be gone (iOS swallowed its `pointerup`): a new
  `isPrimary` touch, a mouse press replacing a touch, the touch-fallback's active touch missing from `e.touches`, or
  silence ≥ `Input.STALE_MS` (6 s) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the **parent gate** (settings); a
  quick tap or sliding off does nothing (tested).

## 5. Adding a language / a thing
- New animal / thing kind: `ANIMALS` / `THING_KINDS` (+ `KIND_ALIAS` for an old name), `NAMES.*.animal|word|thing`,
  `WORDS.*`, `WORD_LIST`, a `found.<kind>` key, the `sayFound` / `kvRaw` branch, and run the test.
- New language: `LANGS`, `NAMES[xx]` (all kinds), `CONES`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `WORD_LIST[xx]`, a
  complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`, `thingPhrase` word order, the
  helper-name TTS fix in `speech()`; `voice.js`: `LANG_TAG`, `PREFERRED`.
