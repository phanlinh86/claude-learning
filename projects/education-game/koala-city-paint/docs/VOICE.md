# Kiki Paints the City — Voice, language and input

Files: `game/js/i18n.js` (`KC.I18N`), `game/js/voice.js` (`KC.Voice`), `game/js/input.js` (`KC.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 14 900 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` key that `index.html` / `ui.js` / `main.js` use, 3 wordings per
instruction, every prompt × colour / shape / animal × size / spot × n 1–12 (EN plurals), every name kind × value
(DESIGN §6 names + clues), **a sea-word ban** (fish, sea, shell, turtle, bubble … / cá, biển, rùa, vỏ sò, ngọc, bong bóng …
in every line, name and picture name), no `màu màu`, no unfilled `{param}`, a negative-word ban, `words()` (digits +
no-diacritic forms) matched back by the matcher, exact `sayPick / sayPaint / sayWrong / sayNeedPaint / sayNotThis /
sayAlive` lines plus a sweep of every thing × role × topic and every wrong-dot colour pair, garbage events, speech text,
the tap input layer, parent hold gate, voice queue / interrupt / unlock with a fake `speechSynthesis`, recognizer.
**When the city `game/js/pictures.js` exists** (its `KC.CITY_ANIMALS` no longer contains `fish`) the test adds every
`KC.PART_NAMES` value (and every `nameKind:'part'` value of every template) and fails on a part name without its own EN + VI
entry; **when the city `content.js` exists** (it mentions `matchDot`) it renders every `promptKey` / Talk key + params
`makeRound` / `makeTalk` produce for ages 3–7.
The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one from Nini's Sea Painting; the wording is new.

### What changed versus Nini's Sea Painting (29 Nov 2026)
- All text rewritten for the city: titles, topics, weather (times of day), prompts, alive, surprises, Talk; no sea words left
  (tested). Kiki is a koala ("gấu koala Kiki" in the VI welcome).
- **`p.colors {color}`** is the matchDot prompt ("Red paint! Find the red dot!") — it no longer takes or names `{part}`.
- New keys: `wrong.dot`, `notThis.dot {color}`, `clue.<animal>`, `alive.{drive,hop,fly,float,glow}` (+ `.thing`),
  `alive.any`, `surprise.pot` (`surprise.flower` kept as an alias), `weather.0..3` = morning / noon / sunset / night.
- Removed: `alive.{swim,scuttle,sail,bob}` (+ `.thing`). `sayAlive` with an unknown kind → `alive.any`.
- `p.animals` / `talk.animals` speak the animal's clue (derived `{clue}` from `{animal}`).
- `needPaint` / `p.shapes5` name the **paint can** ("hộp sơn") — only age-5 `pickTap` rounds have cans.
- `sayPaint` reads `ev.templateId` for Vietnamese picture-aware part words (bus roof "nóc xe", house roof "mái nhà").
- Spots: balloon / flower / apple / bun. Animals: cat, dog, bird, duck, mouse, rabbit, squirrel, frog.
- voice.js / input.js: only comments changed (Kiki's voice stays rate 0.9, pitch 1.2).

## 0. Wording principles (Kiki)
- **Kiki** is a cheerful little grey koala painter in a cream cap. EN "Kiki"; VI lines "Kiki", titles "Koala Kiki".
  Title "Kiki Paints the City" / "Koala Kiki — Tô Màu Thành Phố"; logo lines "Kiki" / "Paints the City", "Koala Kiki" /
  "Tô Màu Thành Phố". **TTS**: English voices say "Kiki" as written; Vietnamese voices get **"Ki Ki"** (`I18N.speech`;
  the Latin "Kiki" is read as one clipped syllable) — display text keeps "Kiki".
- **Painting vocabulary**: paint / find the dot / tap / beautiful — vi **tô / tìm chấm / chạm vào / đẹp quá**. The brush is
  already loaded, so a colour prompt names the colour and the **dot** ("chấm màu đỏ"), never the part. The paint cans
  (age-5 shapes only) are **"paint can"** / **"hộp sơn"**.
- **Classifiers**: animals "con mèo", shapes "hình tròn", letters "chữ B", numbers "số năm", parts with a kid word
  ("cái thang", "mấy cái nơ", "bánh xe", "tán lá"), counted spots "3 quả bóng bay / 3 bông hoa / 3 quả táo / 3 cái bánh".
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("chấm {color}" →
  "chấm màu đỏ") and **never write "màu {color}"** (tested; no "màu màu"). The bare form (`hue`) is "đỏ".
- **Never negative**: a wrong tap names what was tapped, then the goal ("That’s a yellow dot. Let’s find the blue dot!").
  Maths never gives the answer away. `notThis`, `needPaint`, `already` are not mistakes. Tested word ban: no / not / wrong /
  bad / fail / mistake / oops / fall / sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ / ngã /
  không phải / nhầm.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".
- EN alive lines never put a verb right after `{thing}` ("Look at your {thing} go!") so "friends" (a scene) reads as well
  as "bus".

## 1. API (`KC.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{part:'roof'}`, `{animal:'cat'}`, `{spot:'balloon', n:3}`; objects `{kind,value}` / `{nameKind,nameValue}` are named / phrased |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, animal ({size}), word, part ({template}), spot ({n}), clue, number, dots, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms for Talk-time choices (lower-case, + no-diacritic forms, digits and "số năm" for numbers; animals also by their sound: "meow", "meo meo") |
| `phrase(lang, thing)` / `phrase(lang, kind, value)` | "the circle", "the big cat", "the wheels", "letter D", "small b", "number five", "2 + 3", "yellow" · vi "hình tròn", "con mèo to", "bánh xe", "chữ D", "chữ b thường", "số năm", "màu vàng" |
| `sayPick(lang, ev)` | `pick {color}` → "Blue!" / "Màu xanh dương!" |
| `sayPaint(lang, ev)` | `paint` → per role: part "Red roof — beautiful!" / "Mái nhà màu đỏ, đẹp quá!" (with `ev.templateId:'bus'` → "Nóc xe màu đỏ, đẹp quá!"); shape "The triangle! Beautiful!"; animal "The cat! Hooray!" (sized: "The big dog!"); spot "Splat! A blue apple!"; label "Letter B! Super!", "Small b!", "Five!"; topic `initial` "C is for cat!" / "Chữ V, vịt!"; `oddeven` "Seven is odd!"; `add`/`sub` with `ev.params {a,b}` "2 + 3 is five!"; **count** (`ev.count {i,n}`) → just "Three!" |
| `sayWrong(lang, ev)` | `wrong` → **dot** (`kind:'dot'`) "That’s a yellow dot. Let’s find the blue dot!" / "Đây là chấm màu vàng. Bé tìm chấm màu xanh dương nhé!"; colour (cans) "That’s yellow. Let’s find blue!"; part "That’s the circle. Where is the triangle?"; size "That’s the small duck. Where is the big duck?"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "Rabbit starts with R! Let’s look again!" / "Ếch bắt đầu bằng chữ Ê!" |
| `sayNeedPaint(lang, {color})` | "First pick the blue paint can!" (no colour → "First pick a paint can!") — `pickTap` only |
| `sayNotThis(lang, {color} \| {target})` | **matchDot**: pass the step colour → "Look for the red dot!" / "Bé tìm chấm màu đỏ nhé!"; else the glowing target part → "Paint the shining tail!" |
| `sayAlive(lang, kind \| {kind, templateId})` | `alive {kind}` drive / hop / fly / float / glow ("Beep beep! There it goes!", "Hop, hop, hop!", "Flap, flap! Up, up and away!", "Up it floats!", "Look, the lights are on!"). With the round's `templateId` it names the picture (`I18N.THINGS`, `thingName`; ids are also matched by their words, "red_taxi_2" → taxi; scenes → "friends" / "các bạn"): "Bye-bye, bus! Beep beep!" / "Tạm biệt xe buýt! Bíp bíp!" (`alive.<kind>.thing {thing}`, ≤ 48 chars); unknown kind → `alive.any` |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `talkWrong(lang, kind, value)` | missed Talk answer: "It is an oval! Good try!", "It is the cat! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "C is for", "starts with C", "Big B / small b"), + − =, " — " → ", ", vi "chữ B" → "chữ bờ", vi "Kiki" → "Ki Ki" |
| `initialOf(lang, animal)` | `{word, first}` ("vịt", "V"; "ếch", "Ê") |
| `setChild(name)`, `has`, `keys`, `raw` | `{child}` default for every `t()`; key checks |
| constants | `langs, TOPICS, CITY_ANIMALS, SPOTS, ALIVE_KINDS, PART_NAMES (the parts i18n knows), NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, THINGS, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

### 1.1 Event fields the helpers read (main passes the world event, plus what it knows)
- **part info** — `ev.part` = the pic part `{role, nameKind, nameValue, size?, text?}` (main: `world.parts` /
  `world.round.pic.parts` by `e.partId`) or the event's own `role / nameKind / nameValue / size`.
- **`ev.templateId`** (the round's picture template) — VI picture-aware part words in `sayPaint`; names the picture in `sayAlive`.
- **`ev.topic`** (main's `ev2` adds `world.topic`) switches to the initial / oddeven / maths lines; `ev.params` = the step's
  params (for "2 + 3 is five!").
- **wrong** — `ev.kind 'dot'|'color'|'part'`, `ev.got`, `ev.want` `{nameKind, nameValue, size?}`. matchDot sends
  `{kind:'dot', got:{nameKind:'color', nameValue, part}, want:{nameKind:'color', nameValue}}` — pass it straight through.
  **Size rounds: put `size` on `got` / `want`** (the same animal twice) — without it the line falls back to "Let’s look again!".
- **needPaint** (pickTap only) — the world event has no colour: pass the current step's `color`.
- **notThis** — matchDot: pass `{color: step.color}` → "Look for the red dot!". Other modes: pass `target` = the glowing part.

### 1.2 World event → line (wiring for main.js)
| world event | line |
|---|---|
| `level {level, topic, weather?}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then `t('weather.'+w)` — 0 "Good morning, city!" · 1 "Sunny noon!" · 2 "Pretty pink sunset!" · 3 "Good night, stars!" |
| `round {surprise}` / enter | `t('enter')` (bubble); surprise `'pot'` → `t('surprise.pot')` (said after the prompt); `'pigeon'` → announced when it flies in |
| `ask {promptKey, params, follow?}` | `t(promptKey, params)` — protected prompt. matchDot: `p.colors {color}` "Red paint! Find the red dot!" / "Màu đỏ nè! Bé tìm chấm màu đỏ nhé!"; animals `p.animals {animal, color?}` "Who says meow? Paint the cat red!"; `follow` = `p.tapPart {part}` after the right can (pickTap) |
| `pick {color}` (if the world emits it when the brush loads) | `sayPick` (short; or skip — the prompt already names the colour) |
| brush `flick` / blob launch | sound only ("fwip" + whoosh), no words |
| `splat {partId, color, x, y}` | sound + splash only, **no words** (the `paint` line names it) |
| `paint {partId, color, count?}` | `sayPaint(lang, {…e, part, topic, params, templateId})`; count words queued, no interrupt |
| `stepDone` | `t('stepDone')` (or nothing when the next `ask` follows at once) |
| `wrong` | `sayWrong(lang, {…e, topic})` — dot / colour / part / maths; `hint` → `t('hint')` |
| `needPaint` / `notThis` / `already` | `sayNeedPaint(lang, {color})` / `sayNotThis(lang, {color: step.color})` (matchDot) or `{target}` / `t('already')` |
| `idle {n}` | `t('idle') + ' ' + prompt` |
| finish / `sweep` | `t('finish')` once, **bubble only, not spoken** |
| `alive {kind}` | `sayAlive(lang, {kind, templateId})` — kinds `drive / hop / fly / float / glow` |
| `puff {x, y}` | exhaust puffs: sound / particles only, no words |
| `soft` (long press / drag on a target) | the `pat` sound only, no words |
| pigeon flies in | `t('surprise.pigeon')` ("Look! A little pigeon is flying by!") |
| `pigeonTap` | `t('pigeon.tap')` ("Coo coo!" / "Gù gù!") |
| `flowerTap` (the pot) | `t('flower.tap')` ("Pop! A flower!" / "Bụp! Một bông hoa!"), first 2 taps only |
| `roundDone` | `t('great')` / `t('praise')` (queued — never cut the last count) |
| `pokeKiki` | repeat the prompt (> 3 s after it was asked and not still waiting to be spoken). The wait ends when the prompt starts, OR when its `Voice.say` promise resolves without starting, OR 6 s after it was asked. When nothing is repeated Kiki's mouth does not flap. |
| `talk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, choice)` |
| `sessionDone {stars}` | `t('party')`, `t('session.done', {stars})` |

### 1.3 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice ("Kiki’s voice"), mic, done,
  stars, chapter {n}, allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay, listening
  ("Kiki is listening…"), tapKiki, tapHint ("Tap the dot that matches the brush"), skip, gallery, langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colour Dots" / "Tìm chấm màu", shapes "Shape Painting", size "Big and Small",
  count "Counting Fun" / "Đếm và tô", animals "City Animals" / "Các con vật trong phố", letters "ABC Balloons" / "Bóng bay
  chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3**: morning / noon / sunset / night (see 1.2).
- **Prompts** (3 wordings; required params → else `p.any`): `p.colors {color}` (matchDot; `{part}` ignored),
  `p.tapPart {part}` (→ `notThis.any`), `p.shapes {shape, color?}`, `p.shapes5 {shape, color}` (→ `p.shapes`; names the
  paint can), `p.size {size, animal, color?}`, `p.animals {animal, color?}` (+ derived `{clue}`; unknown animal → `p.any`),
  `p.count {n, spot?, color?}` (spot balloon / flower / apple / bun, singular or plural id; no spot → "spots"),
  `p.letters {letter}`, `p.lower {letter}`, `p.initial {letter}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`.
- **Clues** `clue.<animal>`: cat "Who says meow?" / "Ai kêu meo meo?", dog woof woof / gâu gâu, bird tweet tweet / "Ai hót
  chíp chíp?", duck quack quack / cạp cạp, mouse squeak squeak / chít chít, frog ribbit / ộp ộp, rabbit "Who has long
  ears?" / "Bạn nào có đôi tai dài?", squirrel "Who has a big fluffy tail?" / "Bạn nào có cái đuôi xù to?".
- **Lines**: `say.pick {color}` (+ `.any`), `say.paint.{part {part,color}, shape {shape,color}, spot {spot,color},
  animal {animal,color}, label {label}, parity {num,parity}, initial {letter,word}, sum {expr,ans}, any}`, **`wrong.dot
  {got,want}`**, `wrong.color {got,want}`, `wrong.part {got,want}`, `wrong.math {got}`, `wrong.parity {num,parity}`,
  `wrong.initial {word,first}`, `wrong.any`, `needPaint {color}` (+ `.any`), `notThis {part}`, **`notThis.dot {color}`**,
  `notThis.any`, `already`, `stepDone`, `finish`, `enter`, **`alive.{drive, hop, fly, float, glow}`** (+ `.thing {thing}`
  for each), `alive.any`, `surprise.pigeon`, `pigeon.tap`, **`surprise.pot`** (alias `surprise.flower`), `flower.tap`,
  `hint`, `idle`, `praise`, `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk**: `talk.intro, talk.right, talk.colors, talk.shapes, talk.size {size}` (→ `talk.sizeAny`), `talk.count {spot}`
  (always plural; → `talk.countAny`), **`talk.animals {animal}` = the clue only** ("Who says quack quack? Show me!" / "Ai
  kêu cạp cạp? Bé chỉ cho Kiki nhé!" — the child names or taps the animal; it also accepts the sound), `talk.letters,
  talk.lower, talk.initial, talk.add {a,b}, talk.sub {a,b}` (→ `talk.calc`), `talk.oddeven` (→ `talk.oddevenAny`),
  `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`. Questions never contain the answer.

### 1.4 Names (DESIGN §6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape | circle, square, triangle, star, heart, rectangle, diamond, oval | hình tròn, hình vuông, hình tam giác, hình ngôi sao, hình trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| animal | cat, dog, bird, duck, mouse, rabbit, squirrel, frog (+size "big cat") | con mèo, con chó, con chim, con vịt, con chuột, con thỏ, con sóc, con ếch (+size "con mèo to") |
| word (initial) | as animal: C, D, B, D, M, R, S, F | mèo M, chó C, chim C, vịt V, chuột C, thỏ T, sóc S, ếch **Ê** (tone marks dropped, the Vietnamese letter kept) |
| size | big, small | to, nhỏ |
| spot | balloon(s), flower(s), apple(s), bun(s) | quả bóng bay, bông hoa, quả táo, cái bánh |
| part (DESIGN list) | body, roof, wheels, door, windows, wall, awning, ladder, cab, umbrella, cart, balloon, basket, kite, tail, bows, trunk, leaves, seat, chimney, sign, lamp, flag, boat … (≈ 125 in `PARTS`, incl. wheel, window, lights, headlights, clock, tower, fence, pot, flower(s), string, stripes, handlebars, helmet, cone, lantern(s), bell, awning, canopy, bumper, hose, siren …) | thân xe, mái nhà (on a vehicle: nóc xe), bánh xe, cánh cửa (vehicle: cửa xe), cửa sổ, bức tường, mái che, cái thang, buồng lái, cái ô, thùng xe, quả bóng bay, cái giỏ, con diều, cái đuôi, mấy cái nơ, thân cây, tán lá, yên xe, ống khói, tấm bảng, cái đèn, lá cờ, con thuyền … |
| picture (`THINGS`, alive lines) | bus, taxi, car, fire truck, ice-cream cart, house, shop, balloon, kite, scooter, tram, tree, building, clock tower, bakery … scenes "friends" | xe buýt, xe taxi, xe ô tô, xe cứu hỏa, xe kem, ngôi nhà, cửa hàng, khinh khí cầu, con diều, xe máy, xe điện, cái cây, tòa nhà, tháp đồng hồ, tiệm bánh … scenes "các bạn" |
Unknown part ids fall back to the id with `_` → space (never crashes) — but the test fails until each gets its own entry.
Vietnamese letter names use kindergarten phonics: b → bờ, c → cờ, k → ca, q → quờ, y → i dài … (`LETTER_VI`).
Recognizer-only forms that look like sea words are deliberate: "sea" (= the letter C) and "xanh nước biển" (= blue).

## 2. Voice (`KC.Voice`) — unchanged proven engine
`init({lang, enabled})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `KC.debug.voiceLog`, also when muted), `spoken(lang, text)`, `RATE` 0.9 / `PITCH` 1.2,
`canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null, transcript, reason?}>`,
`stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox …) −60. Lists are read
  at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Kiki: **rate 0.9, pitch 1.2** (a small bright koala; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese tones).
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s,
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.
- Tips: count words queued (no interrupt) so fast children hear the newest numbers; `roundDone` praise and hints queue;
  feedback (`pick`, `wrong`, `needPaint`) may interrupt. Disable speech for `speed > 1` (log only).

## 3. iOS / Safari findings (re-checked 7 Nov 2026)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only in 2026; W3C Audio Session draft) —
  `Audio.unlock()` (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the
  previous type afterwards (otherwise speech goes to the earpiece / gets quiet).
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale").
- **iOS 26 voices**: the voice chosen in Settings › Spoken Content is ignored by AVSpeechSynthesis / web speech (Apple
  forums regression report, still open late 2025) and downloaded Enhanced voices are often missing from `getVoices()` →
  we always set `utterance.voice` by name (Samantha / Linh are built in). `hasVoice('vi') === false` → show `ui.voiceMissing`.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled (it
  usually needs a network) and is **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed`
  turns it off for the session. Apple's new on-device SpeechAnalyzer (iOS 26) is native-only, not exposed to the web. The
  mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- Reported WebKit hang: `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a
  fresh recognizer per `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).
Sources: MDN `AudioSession.type`; W3C Audio Session WD (Nov 2024); Apple Developer Forums thread 804648 ("AVSpeechSynthesisVoice
ignores user-selected voices in iOS 26"); WebKit "Safari 26" release notes; addpipe "Apple SpeechAnalyzer API".

## 4. Input (`KC.Input`) — one-finger TAP (drag-safe)
```js
const detach = KC.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px
  down:   (x, y, ev) => world.pointerDown(x, y),
  move:   (x, y, ev) => world.pointerMove(x, y),
  up:     (x, y, ev) => world.pointerUp(x, y),   // the world decides tap (< 0.6 s, < 40 px) vs ignored drag
  cancel: ()         => world.cancelDrag(),
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Callbacks receive two NUMBERS `(x, y)` in logical px, then the raw event — never a point object.** Non-finite points are
dropped; an `up` without a mappable point becomes `cancel()`.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**), every `pointermove` of that finger reaches `move`, `up` arrives exactly once — also when lifted
  outside the canvas / over the HUD (capture + window fallback, no double delivery). Quick taps in a row each give down + up.
- **Extra fingers are ignored** (a resting second hand never paints by accident). Recovery when the active finger is known
  to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a mouse press replacing a touch, the touch-fallback's
  active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS` (6 s) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.

## 5. Adding a language / a part
- New part in `pictures.js`: add `id: ['en name', 'vi name']` to `PARTS` in `i18n.js` and run the unit test. If the Vietnamese
  word changes with the picture (roof: "mái nhà" on a house, "nóc xe" on a bus), add it to `VI_VEHICLE` / `VI_BUILDING`.
- New template: add `id: ['en thing', 'vi thing']` to `THINGS` (alive lines name it); ids made of known words
  ("red_taxi_2") are matched automatically.
- New language: `LANGS`, `NAMES[xx]` (all kinds), `PARTS` column, `SPOT_PLURAL`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`,
  `WORD_LIST[xx]`, `GENERIC_SPOT`, a complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`;
  `voice.js`: `LANG_TAG`, `PREFERRED`.
