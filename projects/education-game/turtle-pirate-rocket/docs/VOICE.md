# Coco's Coconut Rocket — Voice, language and input

Files: `game/js/i18n.js` (`CR.I18N`), `game/js/voice.js` (`CR.Voice`), `game/js/input.js` (`CR.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 87 000 checks, self-contained, exits non-zero on failure): identical key
sets, **identical `{params}`** and the same number of wordings in en / vi; every `ui.*` key that `index.html` / `ui.js` /
`main.js` / `render.js` use (legacy `ui.tapBobo` excepted while main.js is rewritten); 3 wordings + `.first` for every prompt;
every `.first` teaches the gesture ("Pull me back and let go! …" / "Bé ơi, kéo Coco ra sau rồi thả tay nhé! …"); every
prompt × value × first × wording × with / without the child's name (≈ 3 500); Vietnamese diacritics, "Bé ơi" + "nhé / nhỉ /
nào" + "bay" in every VI prompt, "fly" in every EN wording; classifiers ("ba con sao biển", "ba con dấu"); a negative-word ban
and a **jungle-word ban** on every template, every rendered line and the three source files (Bobo, bear, bamboo, jungle,
treehouse, lantern, vine, coconut(s), toucan, gibbon, firefly, Rawr, morning … and VI gấu, rừng, đèn lồng, dây leo, nhà trên
cây, tre, vượn, mỏ to, đom đóm, quả dừa, Grừ, buổi sáng … — "coconut rocket" / "Tên Lửa Dừa" (the game's name) and the
monkey's home "in the jungle" / "rừng rậm" (a learning fact) are allowed); tidy rendering (no `{x}`, "undefined", "NaN", no "a
umbrella", capital after a stop); every name kind × value (things, animals, colours, shapes, numbers, starfish, stamps,
islands, moods, surprises); `words()` matched back by the matcher + ≈ 45 noisy kid answers; DESIGN §6 example lines exactly;
a sweep of ≈ 20 000 right / next / stamp / wrong lines; the **flight-line policy** (twang + countdown) with a fake
`speechSynthesis`; the input layer incl. the **slingshot pull** (fake DOM); the parent gate; voice queue / interrupt / noCut /
log / unlock / volume / speed; the recognizer. When the lagoon `content.js` exists (rounds with `flights` and `CR.OBJS = ball
pail shell kite umbrella`) the test renders every ask / right / next / stamp / wrong line of ≈ 160 `makeRound` rounds + every
`makeTalk` question; the copied jungle `content.js` is skipped with a note.

## 0. Wording principles (Coco)
- **Coco** is a cheerful baby **sea turtle** in a captain's hat with a coconut rocket and a slingshot on her beach. EN
  "Coco"; VI lines **"Coco"** ("Mình là rùa Coco"), titles **"Rùa Coco"** (only `ui.title`, `ui.logo1` — tested). Title
  "Coco’s Coconut Rocket" / "Tên Lửa Dừa Của Rùa Coco"; logo lines "Coco’s" / "Coconut Rocket", "Rùa Coco" / "Tên Lửa Dừa";
  `ui.voice` "Coco’s voice" / "Giọng của Coco". Coco says "Ahoy!" / "A hoi!" in `poke`, `party`, `idle` (never "Arr", no
  weapons, no eye patch).
- **TTS name rewrite (as Tobi → "Tô Bi")**: the bubble, the log and `onStart` always show **"Coco"**; `I18N.speech('vi', …)`
  sends **"Cô Cô"** to a Vietnamese voice (whole word only: "Rùa Coco" → "Rùa Cô Cô", "Cocoa" untouched). A Vietnamese voice
  reads the foreign "Coco" as one clipped syllable ("cốc-cô"); "Cô Cô" is two plain level-tone syllables a 4-year-old hears as
  a name. English reads "Coco" as written.
- **Positive only**, no "not" in any game line (tested). Banned: no / nope / wrong / incorrect / bad / fail / mistake /
  oops / sorry / don’t and sai / sai rồi / dở / tệ / hỏng / không đúng / chưa đúng / không phải / trật / nhầm / hư.
- **Things (VI: classifier + noun, colour AFTER the noun)**: EN beach ball, pail, shell, kite, umbrella (`name('en','obj',
  'ball')` = "beach ball", bare word "ball"); VI **quả bóng**, **cái xô**, **vỏ sò**, **con diều**, **cái ô** — "cái xô màu
  đỏ", "vỏ sò nhỏ màu hồng". Starfish on a driftwood sign: **"4 starfish"** (plural = singular) / **"4 con sao biển"**
  ("Một, hai, ba! Ba con sao biển!"); stamps on the map **"3 stamps"** / **"3 con dấu"**; islands "island(s)" / **"hòn
  đảo"**. Scene words: rocket "tên lửa", slingshot **"ná cao su"**, treasure map **"bản đồ kho báu"** / "bản đồ", sign "tấm
  biển", flag "lá cờ". Animals as the base (con bò … bể cá vàng; home-line subject "bạn cá vàng").
- **Moods** (weather 0..3): sunny / breezy / rain / rainbow → name kind `mood` ("sunny day", "windy day", "rain",
  "rainbow" / "trời nắng", "trời gió", "trời mưa", "cầu vồng"); `name('en','mood','windy')` etc. accepted.
- **Surprises** (internal ids kept, DESIGN §5.1; name kind `surprise`, the new ids `parrot` / `dolphin` / `fish` accepted
  too): `toucan` = **parrot** / "bạn vẹt", `gibbon` = **dolphin** / "bạn cá heo", `fireflies` = **little fish** / "các bạn cá
  nhỏ".
- **Right lines only name the thing**: "A red kite!" / "Con diều màu đỏ!"; homes teach the home; countSeq "Number 2!";
  countSel "4 starfish!" (the collect count names it). Said at **`dock`** (§3).
- **Wrong lines** name what was hit, then the goal: "That’s a blue pail. Find a red one!" / "Đây là cái xô màu xanh dương.
  Mình tìm cái màu đỏ nhé!"; countSel "That’s 3 starfish. Find the sign with 4 starfish!".
- Numbers in prompts / names are **digits** (the signs show numerals; TTS reads them). Count runs use words.
- **Child's name**: `setChild(name)`; empty → `{child}` variants skipped, "bé {child}" → "bé".
- **Initials (age 6–7)** — the first letter of the bare noun, tone marks dropped, Ă Â Ê Ô Ơ Ư Đ kept (same rule as
  `content.js` `initialOfName`): EN ball **B**, pail **P**, shell **S**, kite **K**, umbrella **U**; VI bóng **B**, xô **X**,
  vỏ sò **V**, diều **D**, ô **Ô** — matches DESIGN §5.1. content.js takes `I18N.name(lang,'obj',v)` and drops the classifier
  (quả / cái / con …): "beach ball" → B, "cái ô" → Ô, "vỏ sò" → V — the same letters. Notes for content.js: VI diều (D) and dê
  (goat, D) share D; EN pail / pig / penguin share P; EN shell / sheep share S; VI xô is the only X — never two in one
  initial-letter flight. Spoken with kindergarten letter names ("chữ xờ", "chữ ô", "chữ vờ").

## 1. API (`CR.I18N`) — for main.js
All helpers never throw (also with `null` events) and never return a raw `{x}`; `rng` is optional. Events = the world event
+ main's context `{topic, promptKey, params, rule, mode}` (`ev2(e)`: thing from `world.isleById(e.id).thing`). A thing's obj
id is read from **`thing.obj`** (a legacy `thing.ocr` — see §7 — is accepted too). **countSeq: the number of a flight is
`e.need | e.count | e.flight + 1` (aliases `e.launch`, `e.row`) — never `params.n` / `rule.value` (that is k).**

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | a random variant; raw params are named (`{color:'red'}` → "red" + `{COLOR}` "RED" / "màu ĐỎ", `{shape}`, `{animal}`, `{home}` → "on the farm", `{n}` + `{num}` + `{seq}` + `{seqThen}` "1, then 2, then 3" / "1, rồi 2, rồi 3" + `{dotWord}` "starfish" / "con sao biển", `{mood}`, `{thing:{…}}` → "a red kite") |
| `ask(lang, promptKey, params, {first, rng})` | the question, once per round before flight 0. **`first` → teaches the gesture**: "Pull me back and let go! Fly to the RED one!" / "Bé ơi, kéo Coco ra sau rồi thả tay nhé! Bay đến thứ màu ĐỎ nào!". Unknown / missing → `p.any` |
| `sayNext(lang, e, rng?)` | "Next: red!" / "Tiếp nè: màu đỏ nhé!"; countSeq "Now 2!"; countSel "Next: 4 starfish!" |
| `sayRight(lang, e, rng?)` | the name only (§0) |
| **`sayTwang(lang, rng?)`** | "Whee!" / "Vút!" (no rng → canonical; wordings Whee! / Wheee! / Zoom! / Off we go! — Vút! / Vèo! / Bay nào! / Vút vút!). `Voice.sayTwang` uses it |
| `sayLiftoff(lang, rng?)` | "Three, two, one, go!" / "Ba, hai, một, bay!" — only for a long tap-path aim (§2.1) |
| **`sayStamp(lang, e, rng?)`** | `garland {thing, slot}` → "The red kite on our map!" / "Con diều màu đỏ lên bản đồ rồi!" (+ `{child}` variant); no thing → `stamp.any`. `sayLantern` = alias |
| `sayCountUp(lang, n, kind)` | ONE line: "One, two, three, four! Four starfish!" / "Một, hai, ba, bốn! Bốn con sao biển!"; kind **`starfish`** (default, alias `dots`), **`stamps`** (alias `garland`, `map`) → "Three stamps!" / "Ba con dấu!", `isles` |
| `sayFinale(lang, n, rng?)` | "Look at our map! One, two, three! Three stamps!" / "Nhìn bản đồ của mình kìa! Một, hai, ba! Ba con dấu!" |
| `sayWrong(lang, e, rng?)` / `sayWrongHint` | names it + the goal / + "Look at the shiny island!" |
| `sayCount(lang, i)` / `sayCountRun(lang, n, kind)` | "One!" … / "Four starfish!", "Three stamps!", "Ba con sao biển!" |
| `countList` / `seqList` / `seqThen` | as the base |
| `sayName(lang, thing)` / `phrase(lang, thing, opts?)` | "the red beach ball" / "quả bóng màu đỏ" |
| `name(lang, kind, value)` | kinds `color, hue, shape, shapes, obj (toy), objWord, thing, dots / starfish, stamps, isles, animal, animals, word, who, home, homeAt, lives, number / n / seq, letter, sum, diff, parity, size, mood / weather / season, surprise, text / tile` |
| `words(lang, kind, value)` / `choiceWords(lang, choice)` | accepted spoken forms (pail: "bucket", shell: "seashell", umbrella: "parasol"; VI xô: "thùng", vỏ sò: "con sò", "vỏ ốc", ô: "cây dù", "dù"; numbers: "four starfish", "4 con sao biển") |
| `talkWrong(lang, choice, talk?)` | "It is blue! Good try!", "There are 4 starfish! Good try!", "It is an umbrella! Good try!" |
| `speech(lang, text)` | TTS text: letter names, + − =, "…" / " — " → ", ", ALL-CAPS → lower-case, vi "chữ B" → "chữ bờ", **vi "Coco" → "Cô Cô"** |
| constants | `langs, TOPICS, COLORS, SHAPES, OBJS (TOYS alias), ANIMALS, HOMES, MOODS, SURPRISES, ANIMAL_HOME, RULE_KINDS, THING_KINDS, PROMPTS, PARAMS, NAME_TABLE, NOUN, LETTER_VI, MAX_COUNT` |

**Renamed from Bobo's game:** keys `lantern` → **`stamp`**, `lantern.any` → **`stamp.any`**, `ui.tapBobo` → **`ui.tapCoco`**;
`sayLantern` → **`sayStamp`** (alias kept); count kinds `coconuts` → **`starfish`**, `lanterns` → **`stamps`** (the old names
are NOT mapped: `'lanterns'` would count starfish — main.js must pass `'stamps'`); name kinds `coconuts, lanterns` → `starfish,
stamps`; moods `morning noon sunset night` → `sunny breezy rain rainbow`. **New:** `sayTwang`, keys `twang, sling.hint,
sling.plop, bounce, home, flag, treasure`.

### 1.1 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents,
  parentsHold, pause, age, years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic,
  done, stars, chapter {n}, allDone {stars}, welcome {child}, micUnsupported, micDenied, voiceMissing, tapOrSay, listening,
  tapCoco, tapHint ("Pull the rocket back and let go — or tap the island"), doorHint, skip, gallery ("Our treasure map" / "Bản
  đồ kho báu của bé"), langName.en/vi`.
- **topic.\***: colors, shapes, size, count "Starfish Counting" / "Đếm sao biển", animals, letters, lower, initial, add,
  sub, oddeven.
- **weather.0..3** (2 wordings, the first canonical): "What a sunny day!", "Whoosh, it’s windy!", "Pitter-patter, rain!",
  "Look, a rainbow!" / "Trời nắng đẹp quá!", "Vù vù, trời gió rồi!", "Tí tách, trời mưa rồi!", "Nhìn kìa, cầu vồng!".
- **Prompts** (3 wordings + `.first`): `p.colors {color}`, `p.shapes {shape}`, `p.shapes5 {shape}`, `p.size {big}`,
  `p.countSeq {n}`, `p.countSel {n}` ("Fly to the sign with 4 starfish!"), `p.animal {animal}`, `p.home {home}`,
  `p.letters`, `p.lower`, `p.initial {letter}`, `p.add`, `p.sub {n}`, `p.oddeven {parity}`; `p.any`.
- **Flight lines**: `next {what}`, `next.home`, `next.seq {n}`, `next.any`; `right.*`; **`sling.hint`** ("Pull me back… and
  let go!" / "Kéo Coco ra sau… rồi thả tay nhé!"), **`sling.plop`** ("Boing! Aim at an island!" / "Bùm! Bé ngắm vào một hòn
  đảo nhé!"), **`twang`** ("Whee!" / "Vút!"), `liftoff`, `dock` ("Landed!" / "Đáp rồi!"), **`flag`** ("Coco was here!" /
  "Coco đã tới đây!"), **`bounce`** ("Boing!"), **`home`** ("Back home!" / "Về nhà rồi!"), **`stamp {thing}`**, `stamp.any`,
  `finale` ("Look at our map!" / "Nhìn bản đồ của mình kìa!"), **`treasure`** ("X marks the spot!" / "Kho báu đây rồi!"),
  `loop`, `rise` ("Look, little islands!" / "Nhìn kìa, các hòn đảo nhỏ!"), `wipe` ("Swoosh! A big wave!" / "Ào! Một con sóng
  to!").
- **Feedback**: `wrong.*`, `goal.*`, `hint`, `idle {child}`, `poke` ("Hehe! That tickles!" / "Hì hì! Nhột quá!"), `praise`,
  `great {child}`, `party`, `session.done {stars}`.
- **Surprises**: `surprise.toucan` ("Look! A parrot on our slingshot!" / "Nhìn kìa! Bạn vẹt đậu trên ná cao su!"),
  `toucan.tap` ("Hello! Squawk!" / "Xin chào! Két két!"), `surprise.gibbon` ("Look! A dolphin!" / "Nhìn kìa! Bạn cá heo!"),
  `gibbon.tap` ("Eee-eee! A flip!" / "Í í! Lộn một vòng!"), `surprise.fireflies` ("Look! Little fish!" / "Nhìn kìa! Các bạn
  cá nhỏ!"), `fireflies.tap` ("A heart! The fish love you!" / "Một trái tim! Các bạn cá thương bé lắm!").
- **Talk**: as the base; `talk.count` "How many starfish?" / "Có mấy con sao biển nào?".

## 2. Voice (`CR.Voice`) — the proven engine, Coco's pitch, the flight lines
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**), `say(text, {interrupt, priority, prompt, tag, noCut, rate, pitch,
lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise `.text`), **`sayTwang({lang, rng, text, cut})`**
and `sayLiftoff({lang, rng, text, cut})` (promise `.text`), `stop()`, `dropQueued()`, `dropTagged(tags)`, `queuedTags()`,
`currentTag()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`, `onVoicesChanged(fn)`,
`log` (+ `CR.debug.voiceLog`) — every line, also when muted / at test speed, `spoken(lang, text)`, `RATE` 0.9 / **`PITCH`
1.2**, `TWANG_RATE` 1.05, **`TWANG_STALE_MS` 600**, `LIFTOFF_RATE` 1.05, `LIFTOFF_STALE_MS` 1000, `LIFTOFF_CUTS`,
`canListen()`, `listen({lang, choices, timeoutMs})`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(…)`,
`matchDetail(…)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium preferred; Apple novelty voices (Bubbles, Zarvox, Fred …) avoided.
- Coco: **rate 0.9, pitch 1.2** (a baby turtle: brighter than Bobo's 1.15, the same as Tobi's 1.2; above ≈ 1.3 iOS voices go
  robotic, rate < 0.85 smears Vietnamese tones).
- Queue: 1 speaking + ≤ 2 waiting normal lines (oldest dropped; > 5 s old skipped); priority lines kept up to 6 waiting,
  never the prompt; `interrupt` flushes + cancels and speaks after 50 ms (90 ms on iOS) — except a current `noCut` line,
  which finishes; the interrupting line goes right behind it; watchdog for a missing `onend`; Chrome desktop keep-alive;
  page hidden → stop. Before `unlock()` only the newest line is kept; a `not-allowed` refusal waits for the next `unlock()`.
- Recognition (Talk time only): fuzzy matcher (exact / no-diacritic tokens, number words → digits, edit distance 1–2 for
  long single words, ambiguous → no match, interim matches wait 450 ms). The mic is hidden when `!canListen()`.

### 2.1 The flight-line policy (`sayTwang` / `sayLiftoff`) — tested
Coco's slingshot has **no countdown**: the child decides when to let go, so the release IS the moment — a countdown before it
would be a lie, and one after it lands on the landing. So every flight has **at most ONE flight line, the twang**:

| path | world events | main calls |
|---|---|---|
| **slingshot** (pull & release) | `grab` → `aimChange`… → `launch {id, power}` (no `aim` before it) | `Voice.sayTwang({lang, cut: ['prompt','wrong','hint']})` at **`launch`** |
| **tap** on the right island | `right` → `aim {id}` (auto-pull ≈ 0.5 s) → `launch` | `Voice.sayTwang({…same})` at **`aim`** (it starts as the band snaps back); nothing at `launch` |
| tap, if MECHANICS makes the auto-pull ≥ 1.2 s | `aim` → `launch` 1.2 s+ later | `Voice.sayLiftoff({…same})` at `aim` instead ("Three, two, one, go!") |

Keep one flag per flight in main (`flightLineSaid`, reset at `right` / `grab`) so a flight never gets two.
1. ONE very short line ("Whee!" / "Vút!", random of 4 wordings with main's rng), priority, tag **`'twang'`** (`'liftoff'` for
   the countdown), rate 1.05, Coco's pitch, **noCut** — once handed to the synthesizer, no `interrupt` cuts it.
2. It **cuts** a current line whose tag is in `LIFTOFF_CUTS` (`idle, hint, poke, tap, flavour, rise, dock, wipe, surprise,
   sling, home, bounce`, untagged) — moot once the rocket flies; it **never cuts** `prompt`, `wrong`, `count`, `right` (the
   previous flight's name line), `treasure` or another flight line: then it waits at the FRONT of the queue (after a waiting
   prompt). `opts.cut` adds tags it may cut too — main passes `['prompt', 'wrong', 'hint']`: the child just answered.
3. At most one flight line waits: a newer one replaces a waiting older one (`reason: 'replaced'`).
4. **Stale**: a twang that could not start within **0.6 s** (`TWANG_STALE_MS`; the shortest flight is 0.9 s, a late "Whee!"
   would land on the landing) / a countdown within 1.0 s is dropped (`stale`).
5. Speed > 1 / voice off: logged only (`CR.debug.voiceLog`), like every line.
The name line ("A red kite!") comes at **`dock`** — when the thing is right there beside the landed rocket.

## 3. World event → line (DESIGN §5.2) — what main.js must do
**Speech policy** (proven in the sister games, carried over):
1. **Prompts are protected** (`speakPrompt`: `priority, prompt, tag 'prompt'`): guarded from start until the promise
   resolves (+150 ms); fallback 600 ms + 95 ms × chars. While protected, feedback queues behind it. The `next` reminder too.
   The question the child just answered loses its guard at `right` / `launch`.
2. **Count lines are queued and never cut** (`priority, tag 'count'`).
3. **The wrong line** is `priority, tag 'wrong'`, protected from its start; ≤ 1 per 1.5 s; the same island again is silent.
4. **Coco / surprise / sling taps never cut a protected / count / flight line**: tap lines only when nothing speaks; ≤ 1 per 2 s.
5. **Praise is rate-limited**; the right (name) line is the flight's praise. Rare lines (`rise`, `flag`, `home`, `bounce`,
   `loop`, `wipe`, surprises) are droppable and only when nothing speaks.
6. **A question is repeated only while it can be answered** (`world.interactive`, phase `'play'`). Speech is log-only for
   `speed > 1`.

Flags: **I** interrupt · **Q** queue · **P** protected · **D** droppable (only when nothing speaks / dropped by the next ask) ·
tag in `code`.

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then `t('weather.'+weather)` ("What a sunny day!") | I, then Q; `flavour` |
| `round {round, surprise}` | bubble `t('rise')` (shown, not spoken) | — |
| `rise {id}` | — (bubbly water whoosh); a chapter's very first rise: `t('rise')` rarely (≤ 1 per chapter, 40 %) | D `flavour` |
| `ask {promptKey, params, first}` | `ask(lang, promptKey, params, {first})` — `first` teaches the pull; remember it for `pokeBobo` / `idle` | **P** prompt; drops `flavour`, `right`, `stamp` |
| `next {flight, left}` | `sayNext(lang, ev2(e))`; remember it as the current prompt | **P** prompt; drops `stamp` |
| `grab` | **nothing** (band-stretch creak); reset `flightLineSaid` | — |
| `aimChange {id}` | **nothing** (aim tick) — never speak while the child is aiming | — |
| `slingHint` (a tap on the rocket, no pull) | `t('sling.hint')` ("Pull me back… and let go!"), bubble + voice; the hint hand shows the pull. ≤ 1 per 4 s; within 4 s of the last one → repeat the current prompt instead. Replaces the `pokeBobo` reaction for that tap (main gets both: ignore `pokeBobo` when `slingHint` comes in the same frame) | I unless protected (then Q once), tag `sling` |
| `plop` (released with no island aimed, or pull < 36 px — not a mistake) | `t('sling.plop')` ("Boing! Aim at an island!"); ≤ 1 per 3 s; the 3rd plop in a round → `t('sling.hint')` + the hint hand | I unless protected, tag `sling` |
| `right {id, thing, …}` | nothing spoken: remember `sayRight(lang, ev2(e))` for the dock; the answered question loses its guard; waiting `right` / `idle` / `flavour` / `poke` / `tap` / `surprise` / `sling` lines dropped | — |
| `aim {id}` (tap path) | **`Voice.sayTwang({lang, cut: ['prompt','wrong','hint']})`** (§2.1; `sayLiftoff` only for an aim ≥ 1.2 s); `flightLineSaid = true` | tag `twang`, noCut |
| `launch {id, power}` | if `!flightLineSaid`: **`Voice.sayTwang({…})`** (slingshot path); the released question loses its guard (as at `right`) | tag `twang`, noCut |
| `dock {id, err}` | right island: **the name line** remembered at `right` (not in countSel); the bubble shows it when it starts. A wrong release docks too: then **nothing** here (the `wrong` event speaks) | Q behind the twang, else I; tag `right`, never cut |
| `wrong {id, got, want, streak}` | `sayWrong(lang, ev2(e))`; the miss that brings the hint: `sayWrongHint` | I unless protected / flight line, then **P** `wrong`; ≤ 1 per 1.5 s |
| `bounce` | — ("boing" sound); `t('bounce')` only when nothing speaks AND no wrong line within 2 s (practically never) | D `bounce` |
| `sink {id}` | — (glug) | — |
| `count {i}` (collect, countSel) | first collect `count` only: `sayCountUp(lang, n, 'starfish')` ("One, two, three! Three starfish!" / "Một, hai, ba! Ba con sao biển!"); later `count` events: pip only | **P** count, Q |
| `flag {id}` | — (flag pop); `t('flag')` ("Coco was here!") rarely: the chapter's first flight only, when nothing speaks and no `next` / `finale` follows within 1 s | D `flavour` |
| `garland {id, slot, thing}` (map stamp) | `sayStamp(lang, ev2(e))` ("The red kite on our map!") — **skipped** in countSel, when a `next` / `ask` waits, while another flight follows, and when the finale follows → in practice a stamp thunk + ding | Q, D `stamp` |
| `home` (rocket back in the pouch) | — (whee + band wobble); `t('home')` never in normal play (DESIGN: rare) — only when the session's first flight lands home and nothing speaks | D `home` |
| `finale` | `sayCountUp(lang, garland.length, 'stamps')` ("One, two, three! Three stamps!"); a chapter's **first** finale `sayFinale(lang, n)` ("Look at our map! One, two, three! Three stamps!"); finale `count` events: pips | **P** count, Q; drops `stamp`, `dock`, `flavour` |
| `treasure` (the route reaches the X) | `t('treasure')` ("X marks the spot!" / "Kho báu đây rồi!") — queued after the count line, every finale | Q `treasure` (dropped by the next `ask` if not started) |
| `loop` | `t('loop')` rarely (chapter's round 0), only when nothing speaks | D `loop` |
| `homeLand` | — (soft "pomf") | — |
| `fireworks {x, y}` | — (bubble pops + chimes) | — |
| `roundDone {stars}` | no line (stars fly) | — |
| `wipe {mood}` | `t('wipe')` rarely (chapter 1 round 0, then ≤ 1 in 4), only when nothing speaks | D `wipe` |
| `squish` / `soft {x, y}` | — | — |
| `pokeBobo` (Coco) | phase play + interactive: repeat the current prompt / next line (not while it is spoken); during a protected / count / flight line: queue it once; otherwise `t('poke')` only when nothing speaks. (Not when `slingHint` came with it.) | rule 4, tag `poke` |
| `hint {id}` | nothing when the wrong line already pointed at it; else `t('hint')` | Q priority `hint` |
| `idle {n}` | `t('idle') + ' ' + the current question WITHOUT the first-ask gesture opener` (the plain `ask` wording / the `next` line; ≤ 4 times); from the 2nd idle in a chapter whose child has never pulled: `t('sling.hint')` instead of `t('idle')` | Q `idle` |
| `toucan` / `toucanTap` (parrot) | `t('surprise.toucan')` / `t('toucan.tap')` | Q `surprise` / tap rule 4 `tap` |
| `gibbon` / `gibbonTap` (dolphin) | `t('surprise.gibbon')` / `t('gibbon.tap')` | same |
| `fireflies` / `firefliesTap` (fish) | `t('surprise.fireflies')` / `t('fireflies.tap')` | same |
| pause → resume | play: the prompt / next line; collect (not countSel): the name line again; Talk: the question | priority |
| `talk` / `talkAsk` / `talkResult` / `levelDone` / `sessionDone` | as the base (`talk.intro` + question; `talk.right` / `talkWrong`; `great`; `party` then `session.done`) | as the base |
| `pointerCancel` / Input `cancel` | nothing spoken | — |

**What is rare** (all droppable, only when nothing speaks): `rise`, `flag`, `home`, `bounce`, `loop`, `wipe`, the finale head
(a chapter's first finale), surprise appear lines. Never spoken: `grab`, `aimChange`, `sink`, `homeLand`, `fireworks`,
`roundDone`, `squish`, `soft`, later `count` events.

**Headline rules for main.js**: one question per round (`ask`; its `.first` wording teaches the pull), a short `next` before
every later flight; while the child pulls: silence; at the release (`launch`) or the tap path's `aim` ONE "Whee!"
(`Voice.sayTwang`); at `dock` the name line; a plop or a rocket tap gets a kind gesture hint, never a mistake; counts are ONE
line each; X marks the spot after the finale count; everything decorative is rare and droppable.

**API changes main.js must apply** (from Bobo's main.js): `aim` → `Voice.sayTwang` (not `sayLiftoff`) + `launch` →
`Voice.sayTwang` when no aim preceded; new cases `grab`, `aimChange` (silent), `slingHint`, `plop`, `bounce`, `flag`, `home`,
`treasure`; collect count `sayCountUp(lang, n, 'starfish')` (was `'coconuts'`), finale `sayCountUp(lang, n, 'stamps')` (was
`'lanterns'` — that would now say "starfish"!); `garland` → `I18N.sayStamp` with tag **`stamp`**; every `dropTagged([...,
'lantern', ...])` → `'stamp'`; `T('ui.tapBobo')` → `T('ui.tapCoco')` (also `data-i18n` in index.html); `Input.attach(...,
{ cancel: () => world.pointerCancel ? world.pointerCancel() : world.cancelDrag() })` — and `move: (x, y) =>
world.pointerMove(x, y)` (the pull needs every move). Do not pass `rapidTaps`.

## 4. iOS / Safari findings (survey 22 Nov 2026, re-checked for this game's needs 8 Dec 2026)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+) — `Audio.unlock()` sets it. While the mic listens `voice.js`
  switches to `'play-and-record'` and restores the previous type afterwards.
- **speechSynthesis gesture unlock**: `unlock()` in the first `pointerup` / `touchend` / `click` speaks a silent `' '`; a line
  refused with `not-allowed` is kept and spoken on the next `unlock()`; lines queued before the first tap are re-timestamped.
  Before the unlock only the newest line is kept. A slingshot release is a `pointerup` — a valid gesture for `unlock()`.
- **Voices (iOS 18 → 26)**: iOS 26 still ignores the voice picked in Spoken Content for web speech, and downloaded Enhanced
  / Premium voices are often missing from `getVoices()` since iOS 18 — so `voice.js` always sets `utterance.voice` by name and
  pins `utterance.lang`. Vietnamese **Linh** is built in; if missing, parents install it in **Settings › Accessibility ›
  Spoken Content › Voices › Vietnamese** (`ui.voiceMissing`). The list fills late: `voice.js` polls `getVoices()` for 6 s.
- **Names**: Linh reads "Coco" as a clipped foreign word; "Cô Cô" (two level-tone syllables) is clear — the same rewrite
  that made "Tobi" → "Tô Bi" work. Check on a device that "Vút!" at rate 1.05 is not swallowed (a one-syllable utterance can
  be cut by the 100–300 ms `onstart` delay; the watchdog keeps the queue moving if `onend` never fires).
- **Short lines back to back**: each `speak()` after `cancel()` needs a 50–90 ms gap on Safari or it is dropped (kept); iOS
  can delay `onstart` 100–300 ms per utterance — hence the twang's 0.6 s stale window and noCut covering the gap.
- **Pointer events while dragging**: iOS Safari delivers `pointermove` once per frame (60 Hz; 120 Hz on ProMotion iPads /
  iPhone Pro) already coalesced; `touch-action: none` on the canvas is required or Safari starts a scroll / zoom and sends
  `pointercancel` mid-pull; Control Centre / Notification Centre / app-switcher edge swipes send `pointercancel` (→
  `cancel()`, the rocket springs back). Pointer capture keeps a pull that leaves the canvas (over the HUD, off-screen) alive.
- **Speech recognition** (`webkitSpeechRecognition`) needs **Siri & Dictation** on, usually a network, and is **missing in
  Home-Screen mode** → `canListen()` false; `not-allowed` disables it for the session; a fresh recognizer per `listen()`;
  `vi-VN` results often lack diacritics ("cai xo", "vo so", "cay du") — the matcher compares stripped forms.
- WebKit: after backgrounding the synthesizer can stay paused → `cancel()` + `resume()` on return. iPadOS desktop UA:
  `MacIntel` + `maxTouchPoints > 1`. No regex look-behind (iOS < 16.4) — tested.

Sources: [Apple Developer Forums 804648 (iOS 26 voice regression)](https://developer.apple.com/forums/thread/804648),
[764438 (voices missing from Web Speech since iOS 18)](https://developer.apple.com/forums/thread/764438),
[775699 (interimResults in iOS Safari)](https://developer.apple.com/forums/thread/775699),
[Readium: SpeechSynthesis in browsers and OSes](https://readium.org/speech/docs/WebSpeech.html), MDN `AudioSession.type`,
MDN `touch-action`, MDN `getCoalescedEvents`.

## 5. Input (`CR.Input`) — one finger, press + DRAG
```js
const detach = CR.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px
  down:   (x, y, ev) => world.pointerDown(x, y), // judged at once: grab the rocket (≤ 120 px) / an island / a surprise / soft
  move:   (x, y, ev) => world.pointerMove(x, y), // every move of that finger while down (the pull)
  up:     (x, y, ev) => world.pointerUp(x, y),   // release → launch / plop / slingHint (tap on the rocket)
  cancel: ()         => world.pointerCancel(),   // pointercancel, lost capture, blur, hidden, detach.cancel() (rotation)
  hover:  (x, y)     => {}
});
detach.cancel(); detach.isActive(); detach();
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event.** `down` fires synchronously inside `pointerdown` (`touch-action: none`, `preventDefault`, pointer capture). Every move
of the active finger reaches `move` synchronously and in order (the browser coalesces to one per frame; a move to the same
logical point as the last one is skipped); also over the HUD / bubble / off the canvas (capture, or the window fallback —
never twice). `up` exactly once at the release point. **`cancel()` instead of `up`** on pointercancel, lost capture while
down, window blur, page hidden, `detach.cancel()`; that finger's later moves / up are dropped. A mouse whose button is found
released during a move (mouseup lost outside the window) ends with `up()` at that point. **One active pointer**: extra
fingers are ignored (a second hand never ends a pull early or taps a second island). A stuck pointer is recovered (new primary
touch, missing touch, silence ≥ `Input.STALE_MS` 6 s). Targets `button, .screen, #hud, .no-game-input` are skipped on press
(HUD, speech bubble and menus never reach the canvas). Touch + mouse fallback without `PointerEvent` (same drag semantics).
`rapidTaps` is kept, harmless and off — never pass it here.
- `kidProof()`: blocks pinch, double-tap zoom, long-press callout / selection, rubber-band & pull-to-refresh (a pull near the
  top edge can never refresh the page), context menu, Ctrl/⌘ zoom and refresh keys. `holdButton(el, ms = 2000, onDone,
  onProgress)` → `off()`: the parent gate (tested).
- Functional QA must drive **real CDP touch events**: a drag from `debug.rocketScreen()` to `debug.pullFor(id)` (touchStart,
  ≥ 6 touchMove steps, touchEnd) and taps on `debug.isleScreen(id)`.

## 6. Adding a thing / a language
- New obj: `OBJS`, `NAMES.*.obj | objWord`, `WORDS.*.obj`, `OBJ_ALIAS`, the test's `OBJS` / `VI_NAMES.obj` / `EN_NAMES.obj`
  / `OBJ_INITIAL`. New animal: `ANIMALS`, `ANIMAL_HOME`, `NAMES.*.animal | animals | word | who`, `WORDS.*.animal`. New
  surprise: `SURPRISES`, `SURPRISE_ALIAS`, `NAMES.*.surprise`, `WORDS.*.surprise`, keys `surprise.<x>` + `<x>.tap`.
- New prompt: `PROMPTS` + `p.x` (3 wordings) and `p.x.first` (starting with the gesture line) in both languages; the test's
  `PROMPT_VALUES`; a `nextWhat` branch for `sayNext`.
- New language: `LANGS`, every `NAMES[xx]` table, `NOUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, a complete `STR[xx]`,
  `CHILD_FALLBACK[xx]`, `seqThen` joiner, the `speech()` name rewrite; `voice.js`: `LANG_TAG`, `PREFERRED`.

## 7. Notes for the other engineers
- **`ocr:` typo from the namespace rename**: the `BJ → CR` / `bj: → cr:` replace also turned the object key **`obj:`** into
  **`ocr:`** in the copied code: `content.js` 179 (the `obj()` thing constructor — every obj thing carries `ocr`, not `obj`!)
  and 522 (`initialGroups`: every obj's initial is `null`), `render.js` 171–173 / 665, `isle_art.js` 1049 / 1478,
  `tests/unit/isle_art.test.js`, `tests/unit/run.js`, `tests/visual/common.js`, `tools/isle_sheet.js`. i18n.js and its test
  are fixed and read `thing.obj` (a legacy `thing.ocr` is still named, so nothing goes blank); the owners should change every
  `ocr:` back to `obj:`.
- content.js' initial table matches i18n (§0): `INITIAL_OBJS` can be all five objs (VI `ô` → Ô, no digraph).
