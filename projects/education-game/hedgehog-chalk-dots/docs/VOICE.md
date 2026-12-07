# Tobi's Chalk Dots — Voice, language and input

Files: `game/js/i18n.js` (`TC.I18N`), `game/js/voice.js` (`TC.Voice`), `game/js/input.js` (`TC.Input`).
Test: `node tests/unit/i18n_voice.test.js` (≈ 31 000 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` key that `index.html` / `ui.js` / `main.js` use, 3 wordings per
instruction / frequent line, every prompt × value sweep, `p.seq` routing (first / next, numbers 1–12, letters), every name
kind × value (colours, shapes, sizes, animals, **pic** names, numbers 0–20, EN letters A–Z, Vietnamese letters), `words()`
matched back by the matcher, exact DESIGN example lines, a sweep of every connect label / wrong pair / notYet / reveal /
alive line, **a koala / painting word ban** (koala, Kiki, paint, brush, easel / gấu, tô màu, hộp sơn, cọ …), a
**negative-word ban** (wrong, no, not, bad, mistake, oops, sorry … / sai, không đúng, chưa đúng, nhầm, không phải … — the
only "not" allowed is "Not yet!" in `notYet`), no unfilled `{param}`, speech text (`Tobi` → `Tô Bi`), the input layer
(incl. coalesced moves), the parent gate, the voice queue / interrupt / unlock with a fake `speechSynthesis`, the recognizer.
Optional, failure-tolerant checks: when `pictures.js` loads, every template's `name` must have an EN + VI picture name;
when the NEW `content.js` (it mentions `p.seq`) loads, every `promptKey` + params + dot label + Talk question it makes for
ages 3–7 must render clean. A load error in those files (another engineer mid-rewrite) prints a NOTE, never a failure.

### What changed versus Kiki Paints the City (7 Dec 2026)
- All text rewritten for Tobi the hedgehog and his chalkboard: title "Tobi's Chalk Dots" / "Nhím Tobi Nối Chấm Phấn",
  logo "Tobi's" / "Chalk Dots", "Nhím Tobi" / "Nối Chấm Phấn", welcome, tagline, weather lines for the café street.
- Vietnamese TTS: `I18N.speech('vi', …)` turns **"Tobi" into "Tô Bi"** (the old "Ki Ki" rule is gone).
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

## 0. Wording principles (Tobi)
- **Tobi** is a cheerful little hedgehog with a striped scarf and a fat stick of white chalk. EN "Tobi" ("Tobi the
  hedgehog" in the welcome); VI titles "Nhím Tobi", lines "Tobi". **TTS**: English voices say "Tobi" as written;
  Vietnamese voices get **"Tô Bi"** (`I18N.speech`) — the display text keeps "Tobi".
- **Chalk vocabulary**: dot / connect / draw / line / board — vi **chấm / nối / vẽ / đường phấn / bảng**. Every prompt
  says what to find ("Find the red dot!", "Where is two?").
- **Classifiers**: animals "con mèo", shapes "hình tròn", letters "chữ B", numbers "số năm", pictures "xe buýt", "cái ô",
  "ngôi nhà", colours "chấm màu đỏ".
- **Colours**: `name('vi','color','red')` = "màu đỏ"; VI lines put `{color}` after the noun ("chấm {color}") and never
  write "màu {color}" (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong dot names what was tapped, then the goal ("That’s the blue dot. Let’s find the red dot!").
  Maths and the first-letter topic never give the answer away. `notYet`, `already`, `dragCancel` are not mistakes.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".

## 1. API (`TC.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'cat'}`, `{pic:'bus'}`; objects `{kind,value}` / `{nameKind,nameValue}` → named / dot phrase |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, animal ({size}), word, pic, part, spot ({n}), clue, number, dots, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms for Talk-time (lower-case + no-diacritic forms, digits, "số năm", animal sounds) |
| `phrase(lang, thing)` | "the circle", "letter D", "small b", "number five", "2 + 3" · vi "hình tròn", "chữ D", "chữ b thường", "số năm" |
| `dotPhrase(lang, thing)` | a dot for a sentence: "the red dot", "the big star", "the red heart", "the cat", "number two", "small b", "the small one" · vi "chấm màu đỏ", "hình ngôi sao to", "con mèo", "số hai", "chữ b thường", "cái nhỏ" |
| `sayConnect(lang, ev)` | `connect` → names the label (see 1.2) |
| `sayWrong(lang, ev)` | `wrong` → names the tapped dot, then the goal (see 1.2) |
| `sayNotYet(lang, {want})` | "Not yet! First the red dot." / "Từ từ nhé! Trước tiên là chấm màu đỏ nè!" (no want → `notYet.any`) |
| `sayReveal(lang, ev \| name)` | "What is it? … It’s a bus!" / "Là gì đây? … Là xe buýt!" (reads `ev.name`, `ev.pic` or `ev.templateId`; unknown → `reveal.any`) |
| `sayAlive(lang, {kind, name \| templateId})` | "Bye-bye, bus! Beep beep!" / "Tạm biệt xe buýt! Bíp bíp!"; kind only → "Beep beep! There it goes!"; unknown kind → `alive.any` |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`) |
| `talkWrong(lang, choice)` | missed Talk answer: "It is an oval! Good try!", "Là số bảy đó! Bé cố gắng lắm!" |
| `speech(lang, text)` | TTS text (Voice.say calls it): EN letter names ("letter D", "Big B / small b", "B is for", "starts with B", a lone capital before punctuation "Now C!" → "Now see!"), `+ − =`, `…` → a pause; VI "chữ B" → "chữ bờ", **"Tobi" → "Tô Bi"** |
| `picKey(v)`, `picName(lang, v)` (= `thingName`) | template id / name → pic key / name (`'fire_truck'` → `firetruck` → "fire truck" / "xe cứu hỏa"; unknown → null / '') |
| `initialOf(lang, v)` | `{word, first}` ("ếch", "Ê"; "xe buýt", "X") |
| `setChild(name)`, `has`, `keys`, `raw` | `{child}` default for every `t()`; key checks |
| constants | `langs, TOPICS, CITY_ANIMALS, SPOTS, PICS (=THINGS), PIC_ALIAS, ALIVE_KINDS, NAME_KINDS, PROMPTS, PARAMS, NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT` |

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
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)` then `t('weather.'+w)` — 0 "Good morning, city!" · 1 "Sunny noon at the café!" · 2 "Pretty pink sunset!" · 3 "Good night, city lights!" | interrupt, then queue |
| `round {surprise}` | `t('enter')` ("A new board! Let’s draw!") — bubble only; `surprise:'ladybug'` → `t('surprise.ladybug')` after the first prompt; pigeon announced when it flies in | bubble / queue |
| `ask {first, follow}` | `t(step.promptKey, Object.assign({first: e.first}, step.params))` — content already puts `first` / `start` in `p.seq` params. Seq rounds (`follow`): the count word of the connect just before rides along as ONE line, `I18N.joinLines(lang, count, prompt)` → "Three! … Now four!" / "Ba! … Giờ số bốn nè!", so the 2-line queue never drops a count word (a Tobi tap repeats the prompt alone) | **prompt** (protected) |
| `dotPop`, `dragStart`, `lineDone`, `dust`, `puff`, `hop` | sound / particles only | — |
| `connect {label, n, total, last}` | `sayConnect(lang, ev2(e))` — "Red!", "Two!", "The cat!", "Big star!", "C!", "Small b!", "B is for bus!", "2 + 3 is five!", "Four is even!" (count rounds: just the number word) | seq rounds: held and said with the next prompt (see `ask`), the last one alone (queue); **interrupt** otherwise |
| `wrong {got, want}` | `sayWrong(lang, ev2(e))` — throttle 1.5 s | interrupt |
| `notYet` | `sayNotYet(lang, {want: target label or {nameKind, nameValue} of the step})` — throttle 2.5 s; not a mistake | interrupt |
| `already` | `t('already')` ("We drew that one already! Find the next dot!") — throttle 2.5 s | queue, only when `canInterrupt()` |
| `dragCancel` | `t('dragCancel')` ("Draw the line to a dot!") — **once per round**, else silent | interrupt |
| `soft {offPen}` | a stroke that did not start on the glowing pen dot and ended off the dots: `t('startAtPen')` ("Start at the glowing dot!" / "Bắt đầu từ chấm phấn sáng nhé!") — **once per round**; other `soft` (a long press off the dots): a pat sound only | interrupt |
| `stepDone` | sound only (the connect line already named it) | — |
| `close` | `t('close')` ("Let’s close it up!") — **bubble only, not spoken** (the last count word finishes; the reveal line follows) | — |
| `reveal {name}` | `sayReveal(lang, e)` ("What is it? … It’s a bus!") | interrupt (the closing moment) |
| `alive {kind}` | `sayAlive(lang, {kind, name: round.name})` ("Bye-bye, bus! Beep beep!") | queue |
| `roundDone {stars}` | `t('great')` only on the chapter's last 3★ picture | queue |
| `hint` | `t('hint')` ("This one! Tap the glowing dot.") | queue (after the feedback line) |
| `assist` | sound only | — |
| `idle` | `t('idle') + ' ' + current prompt` (≤ 4×) | queue |
| `pokeTobi` | repeat the prompt word for word | prompt |
| `pigeon` / `pigeonTap` | `t('surprise.pigeon')` / `t('pigeon.tap')` ("Coo coo!") | queue / interrupt-if-allowed |
| `ladybug` / `bugTap` | `t('surprise.ladybug')` ("Look! A ladybug!") / `t('bug.tap')` ("Wheee! Fly, ladybug!") | queue / interrupt-if-allowed |
| `talk` / `talkAsk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, choice)` | prompt / interrupt |
| `sessionDone {stars}` | `t('party')`, `t('session.done', {stars})` | interrupt, queue |

Rule of thumb: **feedback interrupts** (connect in pick mode, wrong, notYet, dragCancel, reveal), **praise and hints queue**
(great, hint, alive), **count words ride with the next prompt**, **prompts are protected** (never cut off by praise / hints).

### 1.3 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic, done, stars, chapter {n},
  allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay, listening, tapTobi, tapHint
  ("Tap the next dot, or draw a line to it"), skip, gallery, langName.en, langName.vi`.
- **topic.\***: colors "Colour Dots" / "Chấm màu sắc", shapes "Shape Dots", size "Big and Small", count "Count the Dots" /
  "Đếm và nối chấm", animals "City Animals", letters "ABC Dots" / "Nối chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3**, **enter**.
- **Prompts** (3 wordings; required params → else the fallback):
  `p.colors {color}` · `p.shapes {shape, color?}` · `p.size {size, shape}` (→ `p.sizeOne {size}`) · `p.animals {animal}`
  (+ derived `{clue}`) · `p.lower {letter, small?}` · `p.initial {word, letter?}` (never says the letter; `word` = an
  animal id, a picture id or the language's word) · `p.add {a, b}` · `p.sub {a, b}` · `p.oddeven {parity}` ·
  **`p.seq {kind 'number'|'letter', value, first?, start?}`** → routed to `p.seq` ("Now three!"), `p.seq.first`
  ("Start at one! Where is two?"), `p.seq.letter` ("Now C!"), `p.seq.letterFirst` ("A, then … B! Where is B?"); `start`
  defaults to value − 1 / the letter before. Anything else / missing → `p.any`.
- **Clues** `clue.<animal>`: cat "Who says meow?" / "Ai kêu meo meo?", dog woof woof, bird tweet tweet, duck quack quack,
  mouse squeak squeak, frog ribbit, rabbit "Who has long ears?", squirrel "Who has a big fluffy tail?".
- **Connect**: `say.connect.color {color}`, `.shape {shape, color?, size?}`, `.animal {animal}`, `.letter {letter}`,
  `.lower {letter}`, `.initial {letter, word}`, `.sum {expr, ans}`, `.parity {num, parity}`, `.any`; numbers use `count.N`.
- **Feedback**: `wrong.dot {got, want}`, `wrong.seq {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`,
  `wrong.initial {letter, word}`, `wrong.any`, `notYet {want}` (+ `.any`), `already`, `dragCancel`, `close`,
  `reveal {pic}` (+ `.any`), `alive.{drive, hop, fly, float, glow}` (+ `.thing {thing}`), `alive.any`.
- **Surprises**: `surprise.pigeon`, `pigeon.tap`, `surprise.ladybug`, `bug.tap`.
- **Praise / help**: `praise`, `great {child}`, `party`, `hint`, `idle`, `session.done {stars}`, `count.0..20`.
- **Talk**: `talk.intro, talk.right, talk.<topic>` (11) + `talk.*Any`, `talk.calc`, `talk.sizeOne`,
  `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`. Questions never contain the answer.

### 1.4 Names
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ … |
| shape | circle, square, triangle, star, heart, rectangle, diamond, oval | hình tròn, hình vuông, hình tam giác, hình ngôi sao, hình trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| size | big, small | to, nhỏ |
| animal | cat, dog, bird, duck, mouse, rabbit, squirrel, frog | con mèo, con chó, con chim, con vịt, con chuột, con thỏ, con sóc, con ếch |
| pic | bus, taxi, fire truck, ice-cream cart, house, shop, hot-air balloon, kite, scooter, tram, tree, cat, bird, umbrella, sailboat, car, truck, boat, rocket, flower, star, heart, cake … (≈ 70 in `PICS`) | xe buýt, xe taxi, xe cứu hỏa, xe kem, ngôi nhà, cửa hàng, khinh khí cầu, con diều, xe máy, xe điện, cái cây, con mèo, con chim, cái ô, thuyền buồm, xe ô tô, xe tải, con thuyền, tên lửa, bông hoa, ngôi sao, trái tim, bánh kem … |
| number | zero … twenty | không … hai mươi |
| letter | A–Z (speech: ay, bee, see …) | kindergarten phonics: a, bờ, cờ, dờ, đờ, e, ê, gờ, hờ, i, ca, lờ, mờ, nờ, o, ô, ơ, pờ, quờ, rờ, sờ, tờ, u, ư, vờ, xờ, i dài |
New picture template: add `key: ['en', 'vi']` to `PICS` (or an alias to `PIC_ALIAS`) and run the test — it fails for a
`pictures.js` template `name` without one.

## 2. Voice (`TC.Voice`) — the proven engine, unchanged
`init({lang, enabled})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `TC.debug.voiceLog`, also when muted), `spoken(lang, text)`, `RATE` 0.9 / `PITCH` 1.2,
`canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null, transcript, reason?}>`,
`stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)` (fuzzy), `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium preferred; novelty voices (Fred, Albert, Zarvox, Pipe Organ …) avoided.
  Lists are read at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Tobi: **rate 0.9, pitch 1.2** (a small bright hedgehog; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese tones).
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s —
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.
- Disable speech for `speed > 1` (log only — the high-speed playtest reads `TC.debug.voiceLog`).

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

## 4. Input (`TC.Input`) — one-finger TAP + DRAW
```js
const detach = TC.Input.attach(canvas, {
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
