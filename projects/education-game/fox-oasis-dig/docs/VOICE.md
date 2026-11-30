# Sasa's Oasis Dig — Voice, language and input

Files: `game/js/i18n.js` (`FO.I18N`), `game/js/voice.js` (`FO.Voice`), `game/js/input.js` (`FO.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 21 600 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` key that `index.html` / `ui.js` / `main.js` use, 3 wordings per
instruction (prompts, `enter`, `rub`, `scoop`, `fly`, `fountain`, `oasis`, `pounce`, `popOut`, surprises, found lines …),
Vietnamese lines carry diacritics, every prompt × colour / shape / size × kind × animal / n 1–12 ("1 shell", "3 shells"),
every name kind × value (DESIGN §6), the DESIGN §5.1 initials, `thingPhrase` for every thing kind, no `màu màu`, no
unfilled `{param}`, no "a orange" / "a owl", a negative-word ban, an **old-theme ban** (no snow / ice / aurora / northern
lights / arctic / polar / bear / Nuka / hat / beanie / gem / fish / slide / belly / seal / tern / reindeer / walrus /
whale / goose, no tuyết / băng / bắc cực / Nu Ca / mũ len / hải cẩu / nhạn / trượt / gấu / tuần lộc / hải mã / "cá" — in
any line, and none of those words in the three source files), `words()` matched back by the matcher, exact `sayFound /
sayWrong / sayCountDone` lines plus a sweep of every thing × topic, every Talk choice kind, garbage events, speech text
(vi "Sasa" → "Sa Sa", vi "meerkat" → "mia cát"), the input layer (fake DOM, every move forwarded), parent hold gate,
voice queue / interrupt / unlock / volume with a fake `speechSynthesis`, recognizer.
The test also loads the real `content.js` and renders every `promptKey` / Talk key + params, the found line of every
target dune and the wrong line of every other dune that `makeRound` / `makeTalk` produce for ages 3–7 in EN + VI.
The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from the sister games; the wording is new.

## 0. Wording principles (Sasa)
- **Sasa** is a cheerful little **fennec fox** with huge ears and a straw sun hat. EN "Sasa" ("I am Sasa the little
  fox"); VI lines "Sasa", titles **"Cáo Sasa"** ("Mình là cáo Sasa"). Title "Sasa’s Oasis Dig" / "Cáo Sasa Đào Cát Ốc
  Đảo"; logo lines "Sasa’s" / "Oasis Dig", "Cáo Sasa" / "Đào Cát Ốc Đảo".
- **TTS of "Sasa" — decision: Vietnamese speech says "Sa Sa"; English keeps "Sasa".** English voices read "Sasa"
  well. vi-VN voices (Linh, Google Tiếng Việt, HoaiMy) see one unknown Latin word and tend to rush it as a foreign
  word, stress one half or spell it. "Sa Sa" is two ordinary level-tone syllables every Vietnamese voice reads evenly —
  how the name should sound. **Space, not hyphen** ("Sa-sa"): a hyphen makes some voices pause oddly or say "gạch
  ngang". Only the whole word is rewritten (`Sasaa` stays); the screen always shows "Sasa". Implemented in
  `speech('vi')` (`RE_SASA`), so every `Voice.say` gets it (tested on every vi line that names Sasa). Same mechanism as
  "Nini" → "Ni Ni" in the paint game and "Nuka" → "Nu Ca" in the snow dig.
- **Meerkat in Vietnamese**: **"chú cầy meerkat"** — "cầy meerkat" is the name Vietnamese wildlife / zoo pages use for
  *Suricata suricatta* (it is a mongoose, "họ Cầy lỏn"; news sometimes says "chồn đất", which is ambiguous). "chú" makes
  it a friendly little character. TTS: `speech('vi')` sends **"mia cát"** for "meerkat" (`RE_MEERKAT`), the way a
  Vietnamese reader says the borrowed word; the bubble shows "meerkat". Dove = **"chim bồ câu"**.
- **Dig vocabulary**: tap / whoosh / dig up / Hooray! — vi **chạm / vù vù / đào / đào … lên / Hoan hô!**. Sand dune =
  **"đụn cát"**. ONE tap is the core gesture ("Tap the sand — whoosh!", "Bé chạm vào đụn cát nào — vù vù!"); no line
  asks the child to rub (circling is an optional speed-up, never taught by voice).
- **Things with classifiers** (DESIGN §6): bucket **"cái xô"**, tile **"viên gạch"** (+ shape: "viên gạch hình tam
  giác", "viên gạch hình ngôi sao"), shell **"cái vỏ sò"**, toys "con lạc đà / con rùa / con thằn lằn / con thỏ / con cú /
  con nhím / con mèo / con dê", the toy itself "thú bông" (plush), tablet **"tấm đá"** (EN "stone tablet"; named by its
  text: "chữ B", "số năm"), dune "đụn cát". Shape names keep "hình" for star / heart so "viên gạch hình …" always reads
  as a shape tile; the matcher still accepts bare "ngôi sao", "sao", "trái tim", "tim".
- **Counting noun**: EN "shell" / "shells" ("Dig up 3 shells!", "One shell! Hooray!", "How many shells?"); VI "cái vỏ
  sò" both ways. The derived param is `{shells}` (plural-aware table `SHELLS`).
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("cái xô
  {color}" → "cái xô màu đỏ") and **never write "màu {color}"** (tested). The bucket found line uses the full form
  ("Cái xô màu đỏ — hoan hô!", REQUIREMENT); the bare form (`hue`, `{bare:true}`) is "đỏ".
- **Never negative**: a wrong dig names what was dug, then the goal ("That’s a blue bucket. Let’s find the red one!" /
  "Đây là cái xô màu xanh dương. Mình tìm cái xô màu đỏ nhé!"). Maths never gives the answer away. `already`, `busy`,
  `sandTap`, `soft`, circling on empty sand are not mistakes. Tested word ban: no / not / wrong / bad / fail / mistake /
  oops / fall / sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ / ngã / không phải / nhầm (seasons
  say "autumn", never "fall").
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".
- **Initials (age 6–7, DESIGN §5.1)**: EN camel C, tortoise T, lizard L, rabbit R, owl O, hedgehog H, cat C, goat G; VI
  words without classifier lạc đà L, rùa R, thằn lằn T, thỏ T, cú C, nhím N, mèo M, dê D (never a tone mark). C (EN) and
  T (VI) are shared, so content.js keeps the initials in one round distinct per language.

## 1. API (`FO.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'camel'}`, `{kind:'shell'}`, `{n:3}`; objects `{kind,value}` / `{nameKind,nameValue}` are named / phrased |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Find the red bucket!" (`p.next` + prompt) for the 2nd step |
| `sayFound(lang, {thing, topic, params, count?}, rng?)` | `found` → bucket "A red bucket — hooray!" / "Cái xô màu đỏ — hoan hô!"; tile "The star tile!" (shapes5: "The blue star!"); toy "The camel! Hello!" / "Con lạc đà! Chào bạn!"; shell "A shell! Hooray!", size "The big shell! Hooray!"; tablet "Letter B! Super!", "Small b!", "Five! Super!"; topic `initial` "C is for camel!" / "Chữ N, nhím!"; `oddeven` "Seven is odd!"; `add`/`sub` with `params {a,b}` "Five! 2 + 3 is five!"; **count** (`count {i,n}`) → just "Three!". Also accepts a bare thing |
| `sayWrong(lang, {thing, got, want, topic, params}, rng?)` | `wrong` → "That’s a blue bucket. Let’s find the red one!", "That’s a circle. Let’s find the triangle!", shapes5 "That’s a red star. Let’s find the blue star!", "That’s the small shell. Let’s find the big one!", "That’s an owl. Let’s find the camel!", "That’s letter D. Let’s find letter B!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "Goat starts with G! Let’s look again!" / "Thằn lằn bắt đầu bằng chữ T! Mình tìm lại nhé!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountDone(lang, n, rng?)` | "Three shells! Hooray!" / "Ba cái vỏ sò! Hoan hô!" (at `stepDone` of a count step) |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | missed Talk answer: "It is blue! Good try!", "It is an oval! Good try!", "It is the tortoise! Good try!", "It is the big one! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing:{kind…}, value}` (bucket/blob → colour, tile → shape, toy → animal, number/dots → number, letter, size, shell → "shell"/"vỏ sò") — pass as `Voice.listen({choices:[{id, words}]})` |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, animal ({size}), word, thing, number, dots, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers) |
| `thingPhrase(lang, thing, {art, color, size, bare, noTile})` | "a red bucket", "the star tile", "the big shell", "the camel", "an owl" / "cái xô màu đỏ", "viên gạch hình ngôi sao", "cái vỏ sò to", "con lạc đà". `noTile` (EN: "the blue star" without "tile") — replaces `noGem` |
| `phrase(lang, {nameKind, nameValue, kind?})` | "the circle", "the small shell", "letter D", "small b", "number five", "2 + 3" · vi "hình tròn", "cái vỏ sò nhỏ", "chữ D", "chữ b thường", "số năm" |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "C is for" → "see is for", "starts with G" → "jee", "Big B / small b"), + − =, " — " → ", ", "…" → ".", vi "chữ B" → "chữ bờ", **vi "Sasa" → "Sa Sa"**, **vi "meerkat" → "mia cát"**; EN unchanged |
| `initialOf(lang, animal)` | `{word, first}` ("thằn lằn", "T") |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS (camel, tortoise, lizard, rabbit, owl, hedgehog, cat, goat), THING_KINDS (bucket, tile, shell, toy, tablet), NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

**Renamed / removed versus Nuka's Snow Dig**: `found.hat → found.bucket`, `found.gem → found.tile`, `found.fish →
found.shell`; derived param `{fish} → {shells}`; option `noGem`/`noStone` → `noTile`; thing kinds hat/gem/fish →
bucket/tile/shell (the old kinds are no longer named — they fall back to neutral lines). **New** keys `fountain`,
`oasis`, `pounce`, `popOut`. `slide` is kept only as an **alias of `pounce`** (same lines) so an older main.js that
still speaks `t('slide')` says a pounce line.

### 1.1 Event fields the helpers read (main passes the world event, plus what it knows)
- **`found {id, thing, count?}`** — pass `{...e, topic: world.topic, params: step.params}` (the step that was answered).
  `thing` is the dune's thing (`{kind, color?, shape?, animal?, text?, size?, nameKind, nameValue}`). The `params`
  matter for shapes5 (colour in the name) and add/sub ("2 + 3 is five!").
- **`wrong {id, kind:'thing', got, want, streak}`** — pass `{...e, thing: mound.thing, topic: world.topic, params:
  step.params}`. Without `thing` the line falls back to bare names ("That’s blue. Let’s find red!").

### 1.2 World event → line (DESIGN §5.2) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *feedback interrupts* unless the prompt is still protected (the
guard in `speakPrompt` lasts until the prompt has actually been spoken); *round-done praise and hints queue*; *count words
queue* (no interrupt — a fast child must hear the newest number, the queue keeps ≤ 2 waiting); *skip a new praise if one
started < 1.2 s ago*. Speech is disabled for `speed > 1` (log only). **The whirlwind makes several events per second —
none of `rub`, `dig {again}`, `scoop`, `fling`, `fountain`, `oasis` may speak more than the rules below say.** The
"rare" lines (`scoop`, `fly`, `fountain`, `oasis`, `pounce`, `popOut`) are flavour: they are only ever *queued* when
nothing is speaking or waiting, at most once per chapter each (`pounce` / `popOut`: ~1 round in 2), and are dropped
rather than delaying a prompt or feedback.

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` — 0 "Spring — the desert is blooming!", 1 "Summer — so hot and sunny!", 2 "Autumn — the dates are ripe!", 3 "Night in the desert — look at all the stars!" | interrupt (new chapter), weather queued |
| `round {round, surprise}` | `t('enter')` "New sand dunes!" / "Đụn cát mới nè!" — shown in the bubble; spoken only when no prompt follows within ~1 s | queue; dropped when the `ask` comes |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first})` — bubble + voice; remember it for `pokeBun` / `idle` | **protected prompt**: `speakPrompt` with `{priority: true}`; the guard lasts until it has actually been spoken |
| first-round tap demo (hint hand taps once; `rubDemo` no longer fires) | `t('rub')` = the **tap hint** "Tap the sand — whoosh!" / "Bé chạm vào đụn cát nào — vù vù!" — **queued after the prompt**, never over it | queue (after the protected prompt) |
| `dig {id, again, rub, assist}` | optional: if the child has not tapped a dune ~6 s after the first prompt of the session, queue `t('rub')` once (never while the prompt is protected) | queue, low priority |
| `rub {id, x, y, dir}` (circling strokes) | — (sound only) | never spoken |
| `scoop {id, i, n}` (one whirlwind gust) | `t('scoop')` "Whoosh, whoosh!" / "Vù vù, vù vù!" **only** on the first gust of the first dig of a chapter, never while the prompt is protected | queue, low priority (drop if anything waits) |
| `puff`, `fling`, `sandLand`, `sandTap`, `soft`, `busy` | — (sound / sand puffs only; `t('busy')` exists for the bubble if wanted) | |
| `reveal {id, thing}` | — (the "pop" sound; the line comes with `found` / `wrong`) | |
| `found {id, thing, count?}` | `sayFound(lang, {...e, topic, params})`; count steps → "One!", "Two!" … | interrupt (feedback); **count words queue** (no interrupt) |
| `fountain {id, x, y}` (the water spring lifts the find) | `t('fountain')` "A water spring!" / "Nước phun lên kìa!" — **rarely**: only the first right find of the session (or of a chapter), never in a count step, only if nothing is speaking or waiting | queue, low priority (drop if busy) |
| `hop {id, float, slot}` (the find floats to the carpet) | `t('fly')` "Up on the flying carpet!" / "Lên tấm thảm bay nào!" — rarely: first find of a chapter, only if idle (and not on the same find that already said `fountain`) | queue, low priority |
| `oasis {id, x, y}` (pool + sprout grow) | `t('oasis')` "Look, a little oasis!" / "Nhìn kìa, một ốc đảo nhỏ!" — **rare**: once per session (e.g. the 3rd oasis), only if idle | queue, low priority (drop if busy) |
| `shelved {id, slot}` | — (carpet "chime") | |
| `stepDone {step}` | count step: `sayCountDone(lang, step.need)` "Three shells! Hooray!"; otherwise nothing | queue |
| `wrong {…}` | `sayWrong(lang, {...e, thing, topic, params})`; after the 2nd miss the hint follows | interrupt unless the prompt is protected (then queue) |
| `already {id}` | `t('already')` (not a mistake) | queue, skip if the same line < 3 s ago |
| `pokeBun` (tap on Sasa) | repeat the current prompt (> 3 s after it was asked and not still waiting to be spoken) | interrupt |
| `hint {id}` | `t('hint')` | **queue** |
| `assist` | `t('hint')` (variant "Sasa will help! This one!") | queue |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` | queue |
| `meerkat` / `meerkatTap` | `t('surprise.meerkat')` "Look! A little meerkat!" / "Nhìn kìa! Chú cầy meerkat nhỏ!"; `t('meerkat.tap')` "Hee hee! The meerkat spins!" | queue / interrupt (tap feedback), never over a protected prompt |
| `dove` / `doveTap` | `t('surprise.dove')` "Look up! A little dove!" / "Nhìn lên kìa! Bạn chim bồ câu!"; `t('dove.tap')` "Wheee! A loop-the-loop!" | same |
| `roundDone {round, stars, misses}` | `t('great')` (0 misses) or `t('praise')` | **queue** (never cut the last count word); skip if a praise started < 1.2 s ago |
| `pounce {x, y}` (Sasa lands head-first in the sand) | `t('pounce')` "Pounce!" / "Nhảy nè — hụp!" — only when the round-done praise has finished (~1 round in 2), never stacked | queue, low priority (drop if anything waits) |
| `popOut {x, y}` (she pops out, sandy nose) | `t('popOut')` "Peekaboo! Sand on my nose!" / "Ú òa! Mũi dính cát rồi nè!" — only on rounds where `pounce` was NOT spoken (so one of the two at most) and only if idle | queue, low priority |
| `shelfLeave` (chapter end, finds rise and fade) | — | |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | interrupt; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` | queue |
| `sessionDone {stars}` | `t('party')` "Look at our flying carpet!", then `t('session.done', {stars})` | interrupt, then queue |

### 1.3 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice ("Sasa’s voice" / "Giọng của
  Sasa"), mic, done, stars, chapter {n}, allDone {stars}, welcome ({child}: "Hi Mai! I am Sasa the little fox. Let’s dig
  in the sand!" / "Chào bé Mai! Mình là cáo Sasa. Mình cùng đào cát nhé!"), micUnsupported, micDenied, voiceMissing,
  tapOrSay, listening ("Sasa is listening…"), tapSasa, tapHint ("Tap a sand dune to dig" / "Bé chạm vào đụn cát để đào
  nhé"), skip, gallery ("Our treasures"), langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colourful Buckets" / "Xô sắc màu", shapes "Shape Tiles" / "Viên gạch hình
  khối", size "Big and Small" / "To và nhỏ", count "Counting Shells" / "Đếm vỏ sò", animals "Toy Animals" / "Thú bông",
  letters "Stone Letters" / "Tấm đá chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3** (spring, summer, autumn, winter night): "Spring — the desert is blooming!" / "Mùa xuân — sa mạc nở
  hoa rồi!", "Summer — so hot and sunny!" / "Mùa hè — nắng nóng quá!", "Autumn — the dates are ripe!" / "Mùa thu — chà
  là chín rồi!", "Night in the desert — look at all the stars!" / "Đêm trên sa mạc — nhìn kìa, bao nhiêu là sao!".
- **Prompts** (3 wordings; required params → else the fallback): `p.colors {color}` "Find the {color} bucket!" / "Bé ơi,
  tìm cái xô {color} nhé!", `p.shapes {shape}` "Dig up the {shape} tile!" / "Bé ơi, đào viên gạch {shape} nhé!",
  `p.shapes5 {shape, color}` (→ `p.shapes`), `p.size {size, kind}` (kind = shell / bucket / tile / toy; toy +
  `{animal}` names the animal; → `p.sizeAny {size}` "Find the big one!"), `p.animals {animal}` "Where is the {animal}?",
  `p.count {n}` "Dig up {n} {shells}!" / "Bé ơi, đào {n} {shells} nhé!", `p.letters {letter}`, `p.lower {letter}`
  (capital shown, `{lower}` derived), `p.initial {letter}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`; `p.any`;
  `p.next` ("Next one!" / "Tiếp nào!").
- **Lines**: `scoop`, `rub` (tap hint), `fly`, **`fountain`**, **`oasis`**, **`pounce`**, **`popOut`**, `slide` (= alias of
  `pounce`), `found.{bucket, tile, shell, toy} {thing}`, `found.label {label}`, `found.parity {num, parity}`,
  `found.initial {letter, word}`, `found.sum {expr, ans}`, `found.any`, `countDone {n}` (`{num} {shells}`), `wrong.thing
  {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`, `wrong.initial {word, first}`, `wrong.any`, `already`,
  `busy`, `stepDone`, `enter`, `surprise.meerkat`, `meerkat.tap`, `surprise.dove`, `dove.tap`, `hint`, `idle`, `praise`,
  `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors` "What colour is
  this bucket?" (a bucket is shown; ignores `{color}`), `talk.colorsWhich {color}` "Which bucket is red?"; `talk.shapes
  {shape}` "Which one is the triangle?" (→ `talk.shapesAny` "What shape is this tile?"); `talk.size {size, kind}` "Which
  shell is small?" (→ `talk.sizeOne` → `talk.sizeAny`); `talk.count` "How many shells?" / "Có mấy cái vỏ sò nào?" (never
  says n; → `talk.countAny`); `talk.animals {animal}` "Where is the camel?" (→ `talk.animalsAny` "Who is this?");
  `talk.letters {letter}` (→ `lettersAny`), `talk.lower {letter}`, `talk.initial {word|animal}` (→ `initialAny`),
  `talk.add / talk.sub {a, b}` (→ `talk.calc`), `talk.oddeven {parity}` (→ `oddevenAny`); `talk.wrong(.a, .animal, .size,
  .letter, .small, .number, .any)`.

### 1.4 Names (DESIGN §6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, hình ngôi sao, hình trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| animal | camel, tortoise, lizard, rabbit, owl, hedgehog, cat, goat (+size "big camel") | con lạc đà, con rùa, con thằn lằn, con thỏ, con cú, con nhím, con mèo, con dê (+size "con lạc đà to") |
| word (initial) | as animal: C T L R O H C G | lạc đà L, rùa R, thằn lằn T, thỏ T, cú C, nhím N, mèo M, dê D |
| thing | bucket, tile, shell, toy, stone tablet | cái xô, viên gạch, cái vỏ sò, thú bông, tấm đá |
| size | big, small | to, nhỏ |
Spoken extras (`words`): "humpy" (camel), "turtle" (tortoise), "gecko" (lizard), "bunny"/"hare" (rabbit), "hoot",
"hedge hog"/"hedgie", "kitty"/"kitten"/"meow", "billy goat"/"baa" … / "rùa cạn", "kỳ nhông" (lizard), "thỏ trắng", "cú
mèo" (owl — beats "mèo" = cat because the longer form scores higher), "mèo con"/"meo meo"/"miu", "dê con"/"be be";
things "pail", "seashell", "mosaic" / "xô", "gạch", "gạch hoa", "vỏ sò", "con sò", "phiến đá". "xanh" alone is ambiguous
(no match), "con" alone matches nothing. Vietnamese letter names use kindergarten phonics: b → bờ, c → cờ, k → ca, q →
quờ, y → i dài … (`LETTER_VI`).

## 2. Voice (`FO.Voice`) — unchanged proven engine
`init({lang, enabled})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `FO.debug.voiceLog`, also when muted), `spoken(lang, text)`, `RATE` 0.9 / `PITCH` 1.25,
`canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null, transcript, reason?}>`,
`stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox …) −60. Lists are read
  at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Sasa: **rate 0.9, pitch 1.25** (a small, bright little fox — a touch higher than the sister games' 1.2; above ≈ 1.3
  iOS voices go robotic, rate < 0.85 smears Vietnamese tones).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting; skill "Loud, clear sound"
  rule). TTS loudness itself is the phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s,
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.

## 3. iOS / Safari findings (re-checked 30 Nov 2026 — nothing new since the 7–8 Nov check)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet).
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale").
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

## 4. Input (`FO.Input`) — one finger: TAP (and optional circling)
```js
const detach = FO.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px
  down:   (x, y, ev) => world.pointerDown(x, y),
  move:   (x, y, ev) => world.pointerMove(x, y),  // EVERY move of the active finger, unthrottled (optional circling = faster gusts)
  up:     (x, y, ev) => world.pointerUp(x, y),   // the world judges the tap AT RELEASE; a press that rubbed is never a tap
  cancel: ()         => world.cancelDrag(),
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Callbacks receive two NUMBERS `(x, y)` in logical px, then the raw event — never a point object.** Non-finite points are
dropped; an `up` without a mappable point becomes `cancel()`. **Unchanged from the snow dig** (only comments changed): the
one-tap whirlwind needs nothing new — the tap still reaches the world only through `FO.Input` (down + up), and the
optional circling uses the same unthrottled `move` path the rub used.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**), every `pointermove` of that finger reaches `move`, `up` arrives exactly once — also when lifted
  outside the canvas / over the HUD (capture + window fallback, no double delivery). Quick taps in a row each give down + up.
- **Circling (optional speed-up)**: `pointermove` of the active pointer is forwarded synchronously, in order and
  **unthrottled** (tested: 120 moves → 120 `move()` calls), with pointer capture so a circle that strays over the HUD /
  bubble keeps reporting. iOS delivers touch `pointermove` at the display rate (60 / 120 Hz, coalesced) — enough for the
  world's stroke detection, so `getCoalescedEvents()` is not used.
- **Extra fingers are ignored** (a resting second hand never digs by accident). Recovery when the active finger is known
  to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a mouse press replacing a touch, the touch-fallback's
  active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS` (6 s) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.

## 5. Adding a language / a thing
- New animal / thing kind: `ANIMALS` / `THING_KINDS`, `NAMES.*.animal|word|thing`, `WORDS.*`, `WORD_LIST`, a `found.<kind>` key, the `sayFound` / `kvRaw` branch, and run the test.
- New language: `LANGS`, `NAMES[xx]` (all kinds), `SHELLS`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `WORD_LIST[xx]`, a
  complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`, `thingPhrase` word order, the helper-name TTS fix in `speech()`;
  `voice.js`: `LANG_TAG`, `PREFERRED`.
