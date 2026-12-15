# Bon's Treasure Trails — Voice, language and input

Files: `game/js/i18n.js` (`DT.I18N`), `game/js/voice.js` (`DT.Voice`), `game/js/input.js` (`DT.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 31 000 checks, self-contained). It checks that every key exists in both
languages with the same key set, **the same `{params}` and the same variant structure**. It also checks:
- only known params are used, and every `ui.*` key `index.html` / `ui.js` / `main.js` uses exists;
- instructions and feedback have 3 wordings;
- every prompt (`p.*` and `p1.*`) renders for every colour, shape × size, n 1–20, animal × clue, letter and a+b;
- **every (animal, clue) pair** content.js can produce: `sound` for parrot / monkey / seal / dolphin (the line says the
  call), `trait` for all 8 (the line says the trait), and a trait-only animal asked with `clue:'sound'` still gets its trait;
- every name kind × value (DESIGN §0.6) is named, every animal has a sound, and no trait contains the animal's own name;
- Vietnamese has its diacritics; no "màu màu", "the the", "chú chú" or "a orange", and no unfilled `{x}`;
- banned negative words are absent, and no bakery words are left;
- **no garden / duckling words are left** (fork of Bibi's Rain Trails): duck, garden, flower, puddle, butterfly, mole,
  raindrop, ribbit, bloom, sprout, water(ed) / vịt, vườn, bướm, chuột chũi, giọt mưa, bông hoa, chậu hoa, ao nước, vũng nước,
  tưới; VI "hoa" only as "chữ hoa" (capital letter); "rain" / "mưa" only in `weather.2` and `weather.3`; and **no fire**
  (fire, burn, flame / lửa, cháy, bỏng) — Bon breathes sparkles;
- `words()` gives digits and no-diacritic forms for every Talk answer, and the matcher maps each one back;
- exact `sayNameTap / sayTraceDone / sayWrong / sayCountDone / sayCritter` lines, plus a sweep of every thing × topic;
- garbage events, speech text, and the tap + trace input layer (coalesced samples, a 600-sample trace, rotation mid-trace,
  the bubble ignored);
- the parent hold gate;
- voice queue / interrupt / unlock with a fake `speechSynthesis` (pitch 1.2), and the recognizer.

**When the island `content.js` exists** (it has the octopus), the test also renders the prompt, name tap, trace-done,
wrong line and Talk question for every step and route that `makeRound` / `makeTalk` produce, for ages 3–7 × every topic.

## 0. Wording principles (Bon)
- **Bon** is a tiny, round sea-foam pirate dragon in a navy polka-dot bandana who lives on Dragon Rock cove. EN "Bon". In
  VI, lines say "Bon" (or "rồng con Bon") and titles say "Rồng Bon".
  - Titles: "Bon’s Treasure Trails" / "Rồng Bon Vẽ Đường Kho Báu".
  - Logo lines: "Bon’s" / "Treasure Trails", and "Rồng Bon" / "Vẽ Đường Kho Báu".
  - Tagline: "Trace the treasure routes, Bon breathes the sparkles, up pop the flags!" / "Bé vẽ theo đường kho báu, Bon
    phun lấp lánh, cờ bật lên phấp phới nhé!".
  - **TTS**: "Bon" is spoken as written in both languages — a Vietnamese voice reads "Bon" naturally (`I18N.speech` keeps
    a hook in case a voice ever clips it). The display text keeps "Bon".
  - Shouted bubble words are spoken as words: "WHEE!" → "Whee!", "VÚT!" → "Vút!" ("ABC" stays spelled).
  - **Bon breathes sparkles, never fire.** No line says fire / burn / flame (tested).
- **Island vocabulary**: treasure map / route / dashes / the big gold star (the start) / trace / slide / sparkles / flag /
  island / palm tree / gold coins / lantern(s) on the rope / loop-the-loop / sparkle fireworks. VI: **bản đồ kho báu /
  đường / các vạch / ngôi sao vàng to / vẽ theo / miết theo / lấp lánh / lá cờ / hòn đảo / cây dừa / đồng vàng / đèn lồng /
  bay nhào lộn / pháo bông lấp lánh** ("pháo bông", not "pháo hoa", so no line has a bare "hoa").
- **Classifiers (VI)**:
  - animals: "con vẹt", "chú khỉ", "hải cẩu", "cá heo", "chú rùa", "bạch tuộc", "cá voi", "bồ nông" (hải cẩu / cá heo /
    cá voi / bạch tuộc / bồ nông read naturally without a classifier); bare words for the initial topic: vẹt, khỉ, hải cẩu,
    cá heo, rùa, bạch tuộc, cá voi, bồ nông;
  - shapes: "hình tròn / hình vuông / hình tam giác / ngôi sao / trái tim / hình chữ nhật / hình thoi". The `{form}` param
    always carries "hình" ("hòn đảo hình ngôi sao");
  - letters "chữ B", numbers "số năm", coins "ba đồng vàng", flags "lá cờ", lanterns "chiếc đèn lồng".
- **Colours**: `name('vi','color','red')` = "màu đỏ", and `{hue}` = "đỏ". VI lines put `{color}` right after the noun
  ("đường {color}" → "đường màu đỏ") and use `{hue}` after "lá cờ" ("lá cờ đỏ"). Never write "màu {color}" (tested).
- **Never negative**: a wrong trace names what was traced, then the goal ("That’s the circle. Let’s trace the
  triangle!"). Maths never gives the answer away. Tapping a start, going off the route and offTap are not mistakes.
  - Banned EN words (tested): no / not / wrong / bad / fail / mistake / oops / fall / sorry / dead.
  - Banned VI words (tested): sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / **đổ** / ngã / không phải / nhầm /
    chết / héo.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording, plus "nào!", "nè", "nhỉ?", "giỏi quá!".
- **Island animals** (8): each has a sound line (`sound.<animal>`) and a trait; the four with a voice also have a call for
  "Who says …?". content.js (`DT.ANIMAL_CLUE`) asks parrot / monkey / seal / dolphin by sound and the others by trait;
  `t()` accepts either clue for any animal (a trait-only animal with `clue:'sound'` routes to its trait).
  - The VI call carries its own verb ("nói xin chào", "kêu khẹt khẹt"), so VI lines say "Ai {call} nhỉ?" — "Ai nói xin chào
    nhỉ?" rather than the odd "Ai kêu xin chào?". EN lines say "Who says {call}?".

| animal | sound EN / VI | call EN / VI | trait EN / VI |
|---|---|---|---|
| parrot | Hello! Hello! / Xin chào! Xin chào! | hello / nói xin chào | can talk / biết nói như người |
| monkey | Ooh-ooh aah-aah! / Khẹt khẹt! | ooh-ooh aah-aah / kêu khẹt khẹt | swings from tree to tree / chuyền cành thoăn thoắt |
| seal | Ar-ar-ar! / Áp áp áp! | ar-ar-ar / kêu áp áp áp | claps its flippers / biết vỗ tay bốp bốp |
| dolphin | Eee-eee! / Ét ét! | eee-eee / kêu ét ét | jumps out of the water / nhảy vọt lên khỏi mặt nước |
| turtle | Peekaboo! / Ú òa! | — (trait only) | carries its shell on its back / cõng chiếc mai trên lưng |
| octopus | Bloop bloop! / Lụp bụp! | — (trait only) | has eight arms / có tám cái chân |
| whale | Whoosh! / Phun phì phì! | — (trait only) | spouts water high up / phun nước lên thật cao |
| pelican | Clack clack! / Lạch cạch! | — (trait only) | has a big beak pouch to scoop fish / có cái túi to dưới mỏ để xúc cá |

No trait contains the animal's own name, so a Talk question like "Who {trait}?" never gives the answer away (tested).
Accepted spoken answers include the calls ("xin chào" → parrot, "khẹt khẹt" → monkey), plurals and common forms
("polly", "sea lion", "tortoise", "con rùa", "chim bồ nông"); "cá" alone (cá heo / cá voi) matches nothing.

## 1. World event → line (main.js follows this table)
### Speaking modes
- **prompt** = `speakPrompt(txt, {priority:true})`. It is protected until spoken and shown in the bubble.
- **feedback** = `speak(txt, {interrupt: canInterrupt()})`. It may cut a queued line, but never a protected prompt.
- **queue** = `speak(txt)`. It waits. The voice queue keeps ≤ 2 waiting lines; the oldest non-priority line is dropped,
  and a line goes stale after 5 s.
- **bubble** = `DT.UI.say(txt)` only. **sound** = synth sound only, no line.

### Helper names
- `ev2(e)` = the event + `{topic: world.topic, params: step.params}`.
- `path(e.id)` = `world.paths.find(p => p.id === e.id)`. Each route has `{what, color, label, goal, nameKind, nameValue}`.

### Event table
| world event | line (helper / key) | mode | rate limit / rule |
|---|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then `t('weather.'+w)` — sunny "Sunny day on Dragon Rock!", breezy "Whoosh! A breezy day — the sails are flapping!", rain "A warm rain shower! Pitter-patter on the map!", rainbow "The rain stopped. Look, a rainbow over the sea!" | interrupt, then queue | — |
| `round {surprise}` | `t('enter')` ("Ta-da! A new treasure map!") | bubble | — |
| `pathPop` | — | sound (star "ting") | — |
| `ask {promptKey, params, n}` | `t(promptKey, params)`. content already sends `p1.*` when there is one route; `t()` falls back `p1.x → p.x → p.any` by itself | **prompt** | remember the text for `pokeBon` / idle repeats |
| ↳ first `ask` of a chapter, ages ≤ 4 | `t('trace.start')` ("Press on the big gold star and slide!") | queue (after the prompt) | once per chapter; **skipped when the prompt already says how**: `/dashes\|gold star\|các vạch\|ngôi sao vàng/i.test(promptText)` (**main.js still tests `/raindrop\|giọt mưa/` — update it**) |
| `nameTap {id, right, nameKind, nameValue, what, color}` | `sayNameTap(lang, Object.assign(ev2(e), path(e.id), {right: e.right}))`. Right: "That’s the blue route! Yes! Now slide your finger along the dashes!". Other: "That’s the circle! Let’s find the triangle!" (maths / initial / odd-even: only the name) | feedback | ≤ 1 per 1.5 s; never a mistake |
| `wrong {got, want, streak, misses}` | `sayWrong(lang, ev2(e))` ("That’s the yellow route. Let’s trace the blue route!", "Ar-ar-ar! That’s the seal. Let’s find the dolphin!") | feedback | ≤ 1 per 1.5 s |
| `offTap` | `t('offTap')` ("Start at the big gold star!") | feedback | **≤ 1 per 4 s** (shares the offPath timer) |
| `offPath {n}` | `t('offPath')` ("Follow the dashes!") | feedback | **≤ 1 per 4 s** |
| `traceStart` | — | sound (sparkle-breath loop) | — |
| `bonFly {state}` | — | sound (wing whoosh) | — |
| `sprout` (twinkle) | — | **sound only** (twinkle pip), never a line | — |
| `traceProgress {total}` | `t('trace.progress')` ("Sparkle!" / "Lấp lánh!") **only at total = 0.5, ages ≤ 4, route length ≥ 450 px** | queue, never interrupts | **at most one progress line per route**; others are sound only |
| `strokeDone {i, n}` | `t('trace.stroke')` only when `i === 0 && n > 1`; later strokes are a chime only | feedback | once per step |
| `tracePause` | optional `t('trace.pause')` ("Bon is waiting! Slide on!") if no `traceStart` follows within 3 s | queue | ≤ 1 per 6 s |
| `traceDone {id, what, value, color}` | `sayTraceDone(lang, Object.assign(ev2(e), path(e.id)))`. Colour "A red route! The flag is up!", shape "A triangle! Beautiful!" / "You traced the triangle! It turns into an island!", size "You traced the big circle!", number "A beautiful three!", letter "Letter B! Beautiful!", initial "D for dolphin!", sum "2 + 3 is five!", parity "Four is even!". **Animal route → the critter line** "Hello! Hello! The parrot jumps for joy!" | interrupt (`interrupt: true`) | lift the prompt guard first |
| `bloom {color}` (flag pops up) | `t('bloom')` ("Look, the flag pops up!" / "Nhìn kìa, lá cờ bật lên rồi!") | bubble (+ flag "fwip") | not spoken: traceDone just spoke |
| `pond {shape}` (shape island) | `t('pond', {shape})` ("A triangle island!" / "Hòn đảo hình tam giác!") | bubble (+ "bloop + rustle") | not spoken |
| `count {i, n}` (a gold coin pops) | `sayCount(lang, i)` ("One!" … "Twenty!") — **always, every coin** | queue, never interrupts; set `promptUntil = now + 700` | never rate-limited: with the 2-line queue a fast pop still ends on the newest numbers, in order |
| `countDone {n}` | `sayCountDone(lang, {n})` ("Three gold coins!" / "Ba đồng vàng!") | queue (after the last count) | — |
| `critter {animal}` | — (traceDone already said `critter.<animal>`) | sound (animal call synth) | — |
| `plant` (a lantern lights) | `t('plant')` ("A lantern lights up!" / "Một chiếc đèn lồng sáng lên!") | bubble (+ "ting-glow") | — |
| `stepDone` | — | — | — |
| `splash` (loop-the-loop firework) | `t('splash')` ("WHEE! Loop-the-loop!" / "VÚT! Bon bay nhào lộn!") | queue | once per round |
| `roundDone {stars}` | `t(stars >= 3 ? 'great' : 'praise')` | queue | **skipped when a praise / splash line started < 1.2 s ago** |
| `hint {idle?}` | `t('hint.path')` | queue | world cooldown 6 s |
| `assist` | `t('assist')` ("Magic breath! Slide anywhere!" / "Hơi thở phép thuật! Bé miết chỗ nào cũng được!") | feedback | once per step |
| `idle {n}` | `t('idle') + ' ' + currentPrompt()` (n ≤ 4; n ≥ 5 → pause) | queue | world backoff 12 → 18 → 27 → 30 s |
| `pokeBon` | repeat the prompt (> 3 s after asked, not still waiting to be spoken, or stuck > 6 s); otherwise `t('pokeBon')` ("Ahoy! Let’s find the treasure!") | prompt | only the perched Bon (a flying Bon ignores taps) |
| `butterfly` (seagull) | `t('surprise.butterfly')` ("Look! A seagull! Tap it!") | queue if `canInterrupt()` | once per round |
| `butterflyTap` | `t('butterfly.tap')` ("Squawk! The seagull says hello!") | feedback | first 2 taps only |
| `mole` (crab peeks out of the sand hole) | `t('surprise.mole')` ("Peekaboo! A crab! Tap it!"), at the peek event, not right after the prompt | queue if `canInterrupt()` | once per round |
| `moleTap {taps}` | `t('mole.tap')` ("Click click! Hee hee!" / "Bạn cua vẫy càng chào bé!") | feedback | taps ≤ 2 |
| `talk` / `talkAsk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` | prompt | — |
| `talkResult` | `t('talk.right')` / `talkWrong(lang, answerChoice)` | interrupt | — |
| `sessionDone {stars}` | `t('party')` ("Look at all our lanterns!"), then `t('session.done', {stars})` ("A whole rope of lanterns! 7 stars! Hooray!") | interrupt, then queue | — |
| `soft`, `levelDone` | — | — | — |

### Notes for main.js
- **Interrupting lines** (all through `feedback()`, so a protected prompt is never cut): nameTap, wrong, offTap, offPath,
  strokeDone, assist, butterflyTap, moleTap. traceDone uses `interrupt: true` after lifting the guard.
- **Protected prompts**: ask, pokeBon repeats, the Talk question.
- **Queued lines**: trace.start, trace.progress, count, countDone, splash, praise, hint, surprises, idle.
- **Bubble only**: enter, bloom, pond, plant. **Sound only**: pathPop, traceStart, bonFly, sprout, critter.
- **Never speak at high frequency.** `sprout` (twinkles) fires about every 70 px and `traceProgress` at 25 / 50 / 75 %.
  Both are sound only, except the one 50 % line for ages ≤ 4 on long routes. Counting is the only fast run of speech, and
  it uses the queue.
- **The trace IS the choice.** A tap on a start star only names it (`nameTap`) and is never a mistake. `wrong` comes only
  after the finger has slid ≥ `wrongSlide` along a wrong route.
- **Praise skip.** `roundDone` praise is skipped when a praise line or the loop-the-loop line started < 1.2 s ago.
- **p1 keys.** If content ever sends `p.*` with `n === 1`, main may try `p1.` + the rest first. `t()` handles missing
  `p1.*` keys by itself.
- **The animals prompt** (`p.animals {animal, clue}`) routes inside `t()`:
  - `clue:'sound'` → `.sound`: "Who says hello? Trace the route to the parrot!" / "Ai nói xin chào nhỉ? Bé vẽ đường đến
    con vẹt nhé!";
  - `clue:'trait'` → `.trait`: "Who has eight arms? Trace the route to the octopus!";
  - turtle, octopus, whale and pelican always use the trait.
  - `talk.animals` routes the same way: "Who says ar-ar-ar?" / "Ai kêu khẹt khẹt nhỉ?". The question never names the animal.
- **aria-labels**: `ui.pause`, `ui.parentsHold`, `ui.quieter`, `ui.louder`, `ui.volume`, `ui.language`, `ui.play`,
  `ui.mic`. HUD lantern counter: `ui.flowers` (kept name) = **`ui.lanterns`** (new alias) "Lanterns" / "Đèn lồng".
  Gallery: `ui.gallery` ("Our lanterns" / "Dây đèn lồng của bé").
- **Kept internal names** (DESIGN §0.1): `bloom` = flag, `pond` = shape island, `countDone {flowers}` = gold coins (the
  param keeps its name; it now fills "gold coin(s)" / "đồng vàng"), `plant` = lantern, `splash` = loop-the-loop,
  `surprise.butterfly` / `butterfly.tap` = seagull, `surprise.mole` / `mole.tap` = crab.
- **Removed bakery keys** (`t()` returns the key itself for them):
  - `say.pick.*`, `needPick.*`, `p.chips*`, `chipsDone`, `already`, `finish`, `hop`, `home.*`;
  - `p.road`, `trace.done.road / stroke`, `wrong.bag / cookie`;
  - `surprise.bird / mouse`, `bird.tap`, `mouse.tap`, `talk.home`, `talk.wrong.home`.

## 2. API (`DT.I18N`)
All helpers never throw and never return '' or a raw `{x}`. `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'parrot'}`. Objects `{kind,value}` / `{nameKind,nameValue}` are named. `got / want / label / what` objects are phrased. An unknown animal is dropped (never "the zebra") |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, form, stroke, size, animal ({size}), word, call, trait, number, dots, flowers / coins ("three gold coins" / "ba đồng vàng"), letter, text, sum, diff, parity` |
| `words(lang, kind, value)` / `choiceWords(lang, choice)` | accepted spoken forms (lower-case, plus no-diacritic forms, digits and "số năm" for numbers). Animals also accept their call ("khẹt khẹt" → monkey). `choice` may be `{id, thing:{kind…}}` (kinds also `flag` → colour, `island` → shape, `coins` → number) or `{nameKind, nameValue}` |
| `phrase(lang, thing)` / `phrase(lang, kind, value)` | "the circle", "the octopus", "the big circle", "the small one", "letter D", "small b", "number five", "2 + 3", "red". VI: "hình tròn", "con vẹt", "hình tròn to", "cái nhỏ", "chữ D", "chữ b thường", "số năm", "màu đỏ" |
| `sayNameTap(lang, ev)` (alias `sayPick`) | name of the tapped start; + `trace.go` when `ev.right`; + `name.look(.color)` towards the goal when not (from `ev.want` or `ev.params` by topic; none for add / sub / initial / oddeven) |
| `sayTraceDone(lang, ev)` | see the table. `ev` = route and/or event: `what / value / color / nameKind / nameValue / label / goal / path` + `topic, params` |
| `sayWrong(lang, ev)` | colour "That’s the yellow route. Let’s trace the blue route!"; animal "Ar-ar-ar! That’s the seal. Let’s find the dolphin!"; size "That’s the small circle. Let’s trace the big circle!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "That’s letter M. Listen: Whale! Let’s look again!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountDone(lang, {n})` | "Three gold coins!" / "Ba đồng vàng!" |
| `sayCritter(lang, {animal} \| animal)` (alias `sayHome`) | `critter.<animal>`: "Hello! Hello! The parrot jumps for joy!" / "Xin chào! Xin chào! Con vẹt nhảy cẫng lên!" (≤ 48 chars, starts with the sound) |
| `sound(lang, a)` / `call(lang, a)` / `trait(lang, a)` | "Hello! Hello!" / "hello" / "can talk" ('' for unknown; call '' for turtle, octopus, whale, pelican) |
| `talkWrong(lang, choice \| kind, value)` | "It is an oval! Good try!", "It is the turtle! Good try!", "Là cái to đó! Bé cố gắng lắm!" |
| `speech(lang, text)` | TTS text (`Voice.say` calls it). EN: letter names ("letter D" → "letter dee", "D for", "Big G / small g"), + − =. VI: "chữ B" → "chữ bờ", hyphens → spaces ("Ta-đa" → "Ta đa"). Both: SHOUT → Shout, " — " → ", " |
| `initialOf(lang, animal)` | `{word, first}`: en dolphin → D, octopus → O; vi vẹt → V, khỉ → K, hải cẩu → H, cá heo / cá voi → C, rùa → R, bạch tuộc / bồ nông → B |
| `setChild(name)`, `has`, `keys`, `raw` | `{child}` default for every `t()`, and key checks |
| constants | `langs, TOPICS, ANIMALS (8), STROKES, NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, SOUNDS, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

### 2.1 Derived params
- `{hue}` ← color, and `{form}` ← shape.
- `{word}`, `{sound}`, `{call}`, `{trait}` ← animal.
- `{lower}` ← letter (`p.lower` / `talk.lower` take the capital in `letter`).
- `{expr}` ← a,b,op / text / sum / diff.
- `{num}` (number word) and `{flowers}` ("gold coin(s)" / "đồng vàng") ← n.
- `{what}` for `p.trace`: `'stroke'` + color → "the red route"; `'road'` + animal → "the route to the whale" / "đường đến
  cá voi"; other kind words name their value.

A missing required param switches to the fallback key:
- `p.size → p.size.any → p.any`;
- `p.animals.sound → .trait → p.animals → p.any`;
- `p1.x → p.x`;
- `trace.done.* → trace.done.any`, `wrong.animal → wrong.path → wrong.any`, `pond → pond.any`, `countDone → countDone.any`;
- `talk.animals.sound → .trait → talk.animalsFind → talk.animalsAny`, and `talk.* → talk.*Any`.

### 2.2 Key list (+ required params)
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, pause, parentsHold, resume, settings,
  holdForParents, age, years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic, done,
  stars, flowers (= lanterns), lanterns (NEW), chapter {n}, allDone {stars}, welcome ({child}), micUnsupported, micDenied,
  voiceMissing, tapOrSay, listening, tapBon, tapHint, skip, gallery, langName.en, langName.vi`.
- **topic.\*** (one banner each):

  | topic | EN | VI |
  |---|---|---|
  | colors | Colour Routes | Đường cờ nhiều màu |
  | shapes | Shape Islands | Hòn đảo hình khối |
  | size | Big and Small | To và nhỏ |
  | count | Counting Coins | Đếm đồng vàng |
  | animals | Island Friends | Bạn bè trên đảo |
  | letters | ABC Routes | Chữ cái trên bản đồ |
  | lower | Big and Small Letters | Chữ hoa, chữ thường |
  | initial | First Letters | Chữ cái đầu tiên |
  | add | Adding Up | Phép cộng |
  | sub | Take Away | Phép trừ |
  | oddeven | Odd and Even | Số chẵn, số lẻ |
- **weather.0..3** (chapter 0..3, all daytime):

  | key | EN | VI |
  |---|---|---|
  | weather.0 sunny | Sunny day on Dragon Rock! | Trời nắng đẹp trên Hòn Đá Rồng nè! |
  | weather.1 breezy | Whoosh! A breezy day — the sails are flapping! | Vù vù! Gió thổi mát rượi — cánh buồm bay phần phật! |
  | weather.2 rain | A warm rain shower! Pitter-patter on the map! | Mưa rào ấm áp! Tí tách tí tách trên tấm bản đồ! |
  | weather.3 rainbow | The rain stopped. Look, a rainbow over the sea! | Tạnh mưa rồi. Nhìn kìa, cầu vồng trên biển! |
- **Prompts** (3 wordings each, `p.*` and `p1.*`): `colors {color}` ("Red! Trace the red route to the red flag!"),
  `shapes {shape}` ("Let’s make a triangle island! Trace the triangle!"), `size {size, shape}` (+ `.any {size}`),
  `count {n}` ("Let’s trace three! Then we count the gold coins!"), `animals {animal, clue}` → `.sound {animal, call}` /
  `.trait {animal, trait}`, `letters {letter}`, `lower {letter}`, `initial {word}` (or `{animal}`), `add {a, b}`,
  `sub {a, b}`, `oddeven {parity}`. Also `p.trace {what}` (+ `.any`) and `p.any`.
- **Naming**: `name.tap {label}`, `name.tap.color {color}`, `name.tap.animal {animal}`, `name.look {want}`,
  `name.look.color {color}`, `trace.go`.
- **Trace**: `trace.start`, `trace.progress`, `trace.stroke`, `trace.pause`, `offPath`, `offTap`, `traceTap`, `assist`
  (magic breath), `hint`, `hint.path`, `trace.done.{color {color}, shape {shape}, size {label}, number {num}, letter
  {label}, initial {letter, word}, sum {expr, ans}, parity {num, parity}, any}`.
- **Rewards**: `bloom` (flag), `pond {form}` (+ `.any`) (shape island), `count.0..20`, `countDone {num, flowers}` (+ `.any`)
  (gold coins), `plant` (lantern), `splash` (loop-the-loop + sparkle fireworks), `critter.<animal>` (8),
  `critter.any {animal}`, `critter.any.0`, `sound.<animal>` (8).
- **Feedback**: `wrong.color {got, want}`, `wrong.path {got, want}`, `wrong.animal {got, want, sound}`, `wrong.math
  {got}`, `wrong.parity {num, parity}`, `wrong.initial {got, word}`, `wrong.any`, `idle`.
- **Story**: `enter`, `surprise.butterfly` / `butterfly.tap` (seagull), `surprise.mole` / `mole.tap` (crab in a sand hole),
  `pokeBon`, `praise`, `great {child}`, `party`, `session.done {stars}`.
- **Talk**:
  - `talk.intro`, `talk.right`;
  - questions: `talk.colors {color}` ("Which flag is red?"), `talk.shapes {shape}`, `talk.size {size}`, `talk.count`
    ("How many gold coins are there?", no params: never says the answer), `talk.animals {animal, clue}` (→ `.sound
    {call}` / `.trait {trait}`), `talk.animalsFind {animal}`, `talk.letters {letter}`, `talk.lower {letter}`,
    `talk.initial {word}`, `talk.add {a,b}`, `talk.sub {a,b}`, `talk.oddeven {parity}`;
  - fallbacks: the `*Any` keys and `talk.calc`;
  - answers: `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)` (`.any`: "Good try! Let’s keep exploring!").

### 2.3 Names (DESIGN §0.6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape / form | circle, square, triangle, star, heart, rectangle, diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục / form: hình ngôi sao, hình trái tim … |
| animal | parrot monkey seal dolphin turtle octopus whale pelican (+size "big whale") | con vẹt, chú khỉ, hải cẩu, cá heo, chú rùa, bạch tuộc, cá voi, bồ nông (+size "cá voi to") |
| word (initial) | as animal (P M S D T O W P) | vẹt V, khỉ K, hải cẩu H, cá heo C, rùa R, bạch tuộc B, cá voi C, bồ nông B |
| size | big, small | to, nhỏ |
| number / flowers (coins) | zero … twenty / "three gold coins" | không … hai mươi (mười lăm) / "ba đồng vàng" |
| letter | as written; speech "ay, bee, see…" | sound names as taught in kindergarten: a, bờ, cờ, dờ, đờ, e, ê, gờ, hờ, i, ca, lờ, mờ … (F ép, J gi, W vê kép, Z dét); the alphabet names "bê, xê, dê" are accepted as answers |
| parity | odd, even | lẻ, chẵn |
| sum / diff | "two plus three" | "hai cộng ba", "bảy trừ hai" |

Note for the content.js author:
- For the VI `initial` topic, use `I18N.initialOf('vi', animal).first`.
- The default `DT.WORDS` (set by i18n.js unless content sets one) has the 8 island animals.
- Talk `show` / choice kinds may be the fork names (`flower`, `flowers`) or the island ones (`flag`, `coins`, `island`).

## 3. Input (`DT.Input`) — tap + trace (unchanged engine)
```
const detach = DT.Input.attach(canvas, { toLogical(cx, cy) → {x, y}, down(x, y, ev), move(x, y, ev), up(x, y, ev), cancel(), hover?(x, y) })
detach.cancel()   // end the active finger now (rotation, resize, pause, Talk) → cancel() once; that finger's later moves/ups dropped
detach.isActive() // a finger is down
detach.stats()    // { downs, moves, coalesced, ups, cancels }
detach()          // remove all listeners
DT.Input.kidProof()                                 // once at boot
DT.Input.holdButton(el, 2000, onDone, onProgress)   // parent gate (hold ⚙ 2 s)
DT.Input.COALESCE = true                            // deliver coalesced samples (tests may switch it off)
```
- **One active pointer.** Extra fingers are ignored: a palm on the iPad must not trace a route or steal the stroke. The
  old finger is treated as gone → `cancel()`, then the new `down()` — when one of these happens:
  - a new *primary* touch arrives;
  - a mouse press replaces a touch;
  - the old pointer has been silent for 6 s (`STALE_MS`).
- **down** fires synchronously inside `pointerdown`, with **pointer capture**.
  - The canvas has `touch-action: none`, and every pointerdown / pointermove is `preventDefault`ed.
  - `kidProof()` blocks document touchmove (no scroll, rubber band or pull-to-refresh while tracing), pinch, double-tap
    zoom, long-press callout, text selection and Ctrl-wheel.
  - An extra finger's touchstart is blocked **only on the game**. When it lands on `Input.UI_TARGETS` (`button, input,
    label, select, textarea, a, [role="button"], .screen, #hud, #bubble, .no-game-input`), it is left alone so its click
    still fires.
- **move is continuous and never throttled**. Every pointermove of the active finger is delivered synchronously.
  - Coalesced samples (`getCoalescedEvents()`) are delivered one by one, in order, so Bon's sparkle trail never cuts a corner.
  - Exact repeats are dropped.
  - The samples' own `pointerId` is ignored (Safari 18.2 reports a wrong one).
- **up** of that finger also arrives when it is lifted over the HUD / bubble / outside the canvas (capture plus a window
  fallback), exactly once.
- **cancel** on `pointercancel`, `lostpointercapture` while down, window `blur`, page hidden, or `detach.cancel()`. The
  world keeps the trace progress (a lift = `tracePause`).
- **HUD / bubble / menus filtered**: presses on `button, .screen, #hud, #bubble, .no-game-input` (`Input.IGNORE`) never
  reach the world.
  - `#bubble` was added for this game: the bubble also carries `.no-game-input`, but the id keeps it safe if the class
    changes.
  - The bubble sits above the canvas, so a tap on it never reaches the canvas listeners. A "tap Bon to repeat" on the
    bubble is a DOM click handled by main/ui.
- Handlers get **numbers** `(x, y, ev)` in logical px (never a point object). Non-finite points are dropped (`up` →
  cancel).

main.js wiring (unchanged):
- `down → world.pointerDown`, `move → world.pointerMove`, `up → world.pointerUp`, `cancel → world.cancelDrag()`.
- On resize / rotation / pause / Talk, call `inputCancel.cancel()`, then `world.cancelDrag()`.

## 4. Voice (`DT.Voice`) — Bon's voice
**Calls**:
- `init({lang, enabled})`, and `unlock()` in the first touchend/click.
- `say(text, {interrupt, priority, rate, pitch, lang})` → Promise `{spoken, reason}`; `sayKey(key, params, opts)` (`.text`).
- `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `setLang`, `setEnabled`,
  `setVolume(0..1)`.
- `onStart(text)` / `onEnd(text)` (talk frames, music ducking), `onVoicesChanged(fn)`, `log` (mirrored to
  `DT.debug.voiceLog`), `spoken(lang, text)`.
- Listening: `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs})` → `{id|null, transcript,
  reason}`, `stopListening()`.
- Matching: `match()` / `matchDetail()`. Fuzzy, in this order: exact tokens → no-diacritic tokens → number words → edit
  distance ≤ 1–2 for long words. The longest / latest form wins; ties give no answer.

**Behaviour**:
- **Voice choice and settings.** The best voice per language is picked: Samantha / Ava / … for EN, **Linh** / Google
  tiếng Việt for VI. Novelty voices are avoided. **rate 0.9, pitch 1.2**: a young, bright, warm tiny dragon. Above ≈ 1.3, iOS
  voices sound robotic; below ≈ 0.85, VI tones smear.
- **Queue.** At most 2 waiting lines; the oldest non-priority line is dropped, and non-priority lines go stale after 5 s.
  `interrupt` flushes the queue, cancels, and speaks after 50 ms (90 ms on iOS, where `speak()` right after `cancel()` is
  dropped).
- **iOS.**
  - Unlock with a silent utterance inside the first gesture. A `not-allowed` error re-queues the line for the next unlock.
  - A watchdog covers `onend` never firing.
  - The synthesizer is reset when the page becomes visible again.
  - The voice list is polled, because it fills late.
- **Chrome desktop**: pause/resume every 10 s (it cuts speech off at 15 s).
- **Mic**:
  - a fresh recognizer per `listen()`;
  - interim results with a 450 ms settle, `maxAlternatives 5`;
  - `audioSession` set to `play-and-record` while listening (Safari 16.4+), restored after;
  - off in iOS home-screen apps (no recognition there).

### 4.1 Current iOS findings (checked 2026-12)
- **Speech needs a gesture.** `speechSynthesis.speak()` stays silent until the first user gesture. main calls
  `Voice.unlock()` inside the first `touchend`/`click` (the ▶ Play tap). The welcome line queued before that is kept and
  spoken right after the unlock, even when the first tap comes late. `speechSynthesis` can also get stuck after
  backgrounding; it is reset on `visibilitychange`.
- **Vietnamese voice.** The VI voice is **"Linh" (vi-VN)**. Since iOS 18 some system voices are missing from
  `speechSynthesis.getVoices()`. When no VI voice is listed, the utterance still gets `lang = 'vi-VN'` (iOS then uses its
  default VI voice if installed), `hasVoice('vi')` is false, and main shows `ui.voiceMissing` (Settings › Accessibility ›
  Spoken Content › Voices → Vietnamese → Linh).
- **Speech recognition (Talk time mic)** uses `webkitSpeechRecognition`, which Safari routes through Siri / Dictation.
  It needs **Siri or Dictation turned on** (Settings › General › Keyboard › Enable Dictation) and microphone permission.
  It is unavailable in **home-screen (standalone) mode**, so `canListen()` is false there and the mic button hides; tap
  answers always work. With permission denied, `canListen()` stays false for the session and main shows `ui.micDenied`.
- **Coalesced pointer samples.** Safari 18.2+ implements `PointerEvent.getCoalescedEvents()` (WebKit bug 210454). Its
  coalesced events can carry a wrong `pointerId`, so input.js trusts the parent event. Older iOS gives one move per event.

Sources: [WebKit bug 210454](https://bugs.webkit.org/show_bug.cgi?id=210454),
[Apple forums: TTS voices missing since iOS 18](https://developer.apple.com/forums/thread/764438).
