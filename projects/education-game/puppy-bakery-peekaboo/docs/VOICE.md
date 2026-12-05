# Pudi's Peekaboo Bakery — Voice, language and input

Files: `game/js/i18n.js` (`PB.I18N`), `game/js/voice.js` (`PB.Voice`), `game/js/input.js` (`PB.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 45 500 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` / `talk.*` / `topic.*` / surprise / `peekTap` / `leap` key that
`index.html` / `ui.js` / `main.js` use, ≥ 3 distinct wordings per instruction and reaction (≥ 4 for the frequent `peekTap` /
`leap`, each ≤ 4 words), Vietnamese lines carry diacritics and a warm "Bé ơi … nhé!" wording, every prompt × colour / shape /
size / animal / n (chips 1–12, EN singular "one chocolate chip"), every name kind × value (the 8 farm animals' names and
sounds exactly, stripped sounds unique), `drumPhrase` for every peeker kind, no `màu màu` / `bánh quy bánh quy`, no unfilled
`{param}`, no "a oval", a negative-word ban, **no word of the ice-band game left in any visible line** (drum / ice /
penguin / lantern / floe / seal / puffin / owl / wolf / walrus / arctic / snow / music / song / band / boom / cymbal / beat /
crash — trống / băng / cánh cụt / đèn / hải cẩu / tuyết / gấu / bùm / xoảng / nhạc / bài hát; only the `ui.music` setting
"Music" / "Nhạc nền" stays) **and none in the source comments of the three files** (penguin / ice / floe / seal / arctic /
trống / boom …; internal identifiers `drum*`, `lantern`, `cymbal` stay by contract), the child's name (empty name → no
dangling comma), `words()` (digits, no-diacritic forms, animal sounds) matched back by the matcher, exact right / wrong /
count-run lines plus a sweep of every peeker × topic × wanted answer, every Talk choice kind (`choiceWords`, `talkWrong`,
spoken answer — also the animal's sound — → right choice), speech text, the tap input layer (fake DOM: a 60-move slide,
capture, extra fingers, cancel), parent hold gate, voice queue / interrupt / unlock / volume / test speed with a fake
`speechSynthesis`, recognizer. **With the bakery `content.js`** (detected by its farm `PB.ANIMALS`) the test renders every
`promptKey` / Talk key + params, the name of every peeker, the right line of every target and the wrong line of every other
peeker that `makeRound` / `makeTalk` produce for ages 3–7 in EN + VI. The engine (voice queue, iOS fixes, matcher,
kid-proofing) is the proven one from the sister games; the wording is new.

## 0. Wording principles (Pudi, the puppy baker)
- **Pudi** is a small, cheerful dove-grey puppy baker with a tall chef's hat, a cream apron and a wooden spoon (DESIGN §0.6).
  EN "Pudi"; VI lines "Pudi", titles **"Cún Pudi"** (the welcome introduces him: "Mình là cún Pudi, thợ làm bánh").
  Title "Pudi’s Peekaboo Bakery" / "Tiệm Bánh Ú Òa Của Cún Pudi"; logo lines `ui.logo1` / `ui.logo2` = "Pudi’s" /
  "Peekaboo Bakery", "Tiệm Bánh Ú Òa" / "Của Cún Pudi" (VI reads top → bottom as "Peekaboo Bakery / of Pudi the puppy").
- **TTS of "Pudi" — no rewrite.** English voices read /ˈpuːdi/; "Pu-đi" is two ordinary Vietnamese syllables for Linh.
- **Peekaboo flavour everywhere**: EN "Peekaboo!", "Boo!", "Whee!", "Hee-hee!", "Knock knock!" — VI **"Ú òa!"**, "Hú hà!",
  "Hi hi!", "Cốc cốc!". The verbs are **find / tap / spot** — VI **tìm / chạm**. No hitting words (no "boom", "whack",
  "đập"): the friends are played with, not hit.
- **Things** (DESIGN §0.3/§0.10; the internal kind names stay): colour cookie (`drum`) "the red cookie" / **"bánh quy màu
  đỏ"**; size "the big cookie" / "bánh quy to", "bánh quy nhỏ"; shape cookie "the star cookie" / **"bánh quy hình ngôi sao"**
  (VI always `shapeH`: "hình tròn / hình vuông / hình tam giác / hình ngôi sao / hình trái tim / hình chữ nhật / hình thoi /
  hình bầu dục"; a Talk question "Hình ngôi sao là cái nào nhỉ?"); counting cookie (`dots`) "the cookie with 3 chocolate
  chips" / **"bánh quy có ba hạt sô-cô-la"** (EN "one chocolate chip"; `{items}` = "chocolate chips" / "hạt sô-cô-la", the
  count run says "chips" / "hạt": "One, two, three chips!" / "Một, hai, ba hạt!"); animals "the cow" / **"con bò"** (the
  classifier "con"); glyph cookies "letter B", "number five" / "chữ B", "số năm". The legacy `big` kind (beat mode, never
  generated) is "the big cookie" / "bánh quy to".
- **Farm friends + sounds** (`name(lang, 'sound', a)`, `soundOf`):

  | animal | EN | EN sound | VI | VI sound | VI word (initial) |
  |---|---|---|---|---|---|
  | cow | cow | moo | con bò | ùm bò | bò (B) |
  | duck | duck | quack | con vịt | cạp cạp | vịt (V) |
  | cat | cat | meow | con mèo | meo meo | mèo (M) |
  | pig | pig | oink | con heo | ụt ịt | heo (H) |
  | frog | frog | ribbit | con ếch | ộp ộp | ếch (Ê) |
  | sheep | sheep | baa | con cừu | be be | cừu (C) |
  | hen | hen | cluck | con gà mái | cục tác | gà mái (G) |
  | mouse | mouse | squeak | con chuột | chít chít | chuột (C) |

  "Con heo" (the word every southern child and most northern picture books use); "lợn" / "con lợn" is accepted when
  spoken. "Con gà mái" (the hen says "cục tác"); "gà" / "con gà" are accepted. Every sound stays unique without diacritics
  (tested), so a spoken "cap cap" or "op op" names one animal. The animal ask is by the sound: "Who says moo? Find the
  cow!" / "Ai kêu ùm bò? Bé tìm con bò nhé!"; right = sound + name ("Moo! The cow!" / "Ùm bò! Con bò!"); a wrong animal
  giggles and says ITS sound, then the goal ("Hee-hee! The cat says meow! Where’s the cow?" / "Hi hi! Con mèo kêu meo meo!
  Con bò đâu nhỉ?").
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("bánh quy {color}" →
  "bánh quy màu đỏ") and **never write "màu {color}"** (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong friend *giggles* — the line starts with "Hee-hee!" / "Hi hi!", names what was tapped, then
  asks where the goal is ("Hee-hee! That’s the blue cookie. Where’s the red one?" / "Hi hi! Đó là bánh quy màu xanh dương.
  Bánh quy màu đỏ đâu nhỉ?"). Taps on hidden pots ("Knock knock!"), brushes, bell taps and taps on the wall are never
  mistakes. Maths never gives the answer away. Tested word ban: no / not / wrong / bad / fail / mistake / oops / fall /
  sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / đổ / ngã / không phải / nhầm.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "kìa!", "giỏi quá!";
  "sô-cô-la" is written with hyphens (how picture books spell it) and sent to TTS as "sô cô la". `ask(…, {next:true})` drops
  a leading "Bé ơi," after every VI prefix ("Thêm nữa nhé! Bạn nào kêu …", "Tiếp nào! Bé tìm bánh quy màu đỏ nhé!"), never
  puts a prefix ending in "nhé!" / "nào!" before a prompt with the same particle, and **never runs the open prefix "Now," /
  "Giờ thì" into an exclamation** ("Peekaboo!", "Ú òa!", "Listen:", "Mình …"): then a "Next one!" / "Tiếp nào!" kind is used.
- **Child's name**: `setChild(name)`; with an empty name every `{child}` variant is skipped, and "bé {child}" → "bé",
  ", {child}!" → "!" (no dangling comma; tested over every key). `right` has a name variant (REQUIREMENT): "Peekaboo — you
  found it, Mai! The red cookie!" / "Ú òa! Bé tìm ra rồi, Mai ơi! Bánh quy màu đỏ!".
- **Initials (age 6–7)**: EN cow C, duck D, cat C, pig P, frog F, sheep S, hen H, mouse M; VI bò B, vịt V, mèo M, heo H, ếch Ê,
  cừu C, gà mái G, chuột C (`WORD_LIST`; = content.js `PB.TOY_WORDS` when it defines them). Initials repeat (EN C, VI C), so
  content.js picks animals with distinct initials per round.
- **Chapters = time of day (DESIGN §0.10)**: `weather.0` "Good morning, bakery!" / "Chào buổi sáng, tiệm bánh!", `weather.1`
  "Noon! The oven is nice and warm!" / "Trưa rồi! Lò nướng ấm quá!", `weather.2` "Look, a pink sunset!" / "Nhìn kìa, hoàng
  hôn hồng!", `weather.3` "Starry night — last batch!" / "Trời đầy sao — mẻ bánh cuối nào!" (the dash = a short pause).
- **Surprises** (internal keys unchanged): `lamb` = a little hedgehog on the counter ("A little hedgehog came for crumbs!" /
  "Bạn nhím nhỏ đến ăn vụn bánh kìa!"; tap → "Roll, roll! A spiky ball!" / "Lăn lăn! Một quả bóng gai!"), `bird` = a
  sparrow on the cupcake shelf ("A sparrow on the cupcake shelf!" / "Chim sẻ đậu trên kệ bánh kìa!"; tap → "Tweet! The
  sparrow sings!" / "Chíp chíp! Chim sẻ hót nè!"), `fireflies` = twinkle stars through the window at night ("Twinkle stars
  came in the window!" / "Sao nhỏ bay vào cửa sổ kìa!"; tap → "Twinkle!" / "Lấp lánh!").
- **Cupcakes** (`lantern`, bubble only): "Yum! A cupcake gets frosting!" / "Ngon quá! Thêm một chiếc bánh kem!" ("bánh kem"
  = the cupcake, "kem" = the frosting). **Bell** (`cymbal`): "Ding!" / "Reng reng!".

## 1. API (`PB.I18N`) — for main.js
All helpers never throw and never return a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).
`e` = the world event **plus** `{ topic: world.topic, params: <current step's params>, promptKey: <current step's key>,
mode: <step mode>, thing: <the peeker's thing> }` (main's `ev2(e)` does this). For `wrong` add the tapped peeker's thing —
if it is missing, it is rebuilt from `e.got` {nameKind, nameValue} + topic.

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'cow'}` (also gives `{sound}`, `{word}`), `{size:'big'}` / `{big:true}`, `{n:3}` (gives `{num}`, `{times}`, `{items}`), `{i, n}` (gives `{done}`, `{left}`); `{thing:{…}}` → its phrase; `{kind,value}` / `{nameKind,nameValue}` objects are named |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Peekaboo! Where’s the red cookie?" / "Now, can you spot the red cookie?" / "Tiếp nào! Bé tìm bánh quy màu đỏ nhé!" |
| `sayRight(lang, e, rng?)` | `right` → "Peekaboo! The red cookie!", "You found the red cookie! Whee!", "Peekaboo! The blue star cookie!" (p.shapes5 only), "Peekaboo! Letter B!" · vi "Ú òa! Bánh quy màu đỏ!", "Bé tìm ra bánh quy màu đỏ rồi! Hú hà!"; **animals** "Moo! The cow!" / "Ùm bò! Con bò!"; chips: with `e.count {n}` the run "One, two, three chips!" / "Một, hai, ba hạt!", without it "Peekaboo! The cookie with three chocolate chips!"; add/sub "Five! 2 + 3 is five!"; oddeven "Seven is odd!"; initial "C is for cow!" / "Chữ B, bò!" |
| `sayWrong(lang, e, rng?)` | `wrong` → colours "Hee-hee! That’s the blue cookie. Where’s the red one?"; shapes "Hee-hee! That’s the circle cookie. Where’s the triangle cookie?"; size "Hee-hee! That’s the small cookie. Where’s the big one?" / "Hi hi! Đó là bánh quy nhỏ. Bánh quy to đâu nhỉ?"; animals "Hee-hee! The cat says meow! Where’s the cow?"; chips "Hee-hee! That cookie has four chocolate chips. Where’s the cookie with three chocolate chips?" / "Hi hi! Bánh quy này có bốn hạt sô-cô-la. Bánh quy có ba hạt sô-cô-la đâu nhỉ?"; letters "Hee-hee! That’s letter D. Where’s letter B?"; maths "Hee-hee! That’s number six. Let’s count again!"; parity, initial as before |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`) — one chip counted aloud |
| `sayCountRun(lang, n, kind?)` | "One, two, three!" (default); `'dots'` or a chip-cookie thing → "One, two, three chips!" / "Một, hai, ba hạt!"; n = 1 "One chip!" |
| `sayCountDone(lang, n, 'dots', rng?)` | "Three chocolate chips! Hooray!" / "Ba hạt sô-cô-la! Hoan hô!" (optional) |
| `sayBeatNudge(lang, e, rng?)` | legacy beat mode only (never generated here): "Two! One more!" / "Hai lần rồi! Thêm một lần nữa!" |
| `sayName(lang, thing \| e)` | a peeker's plain name: "the red cookie" / "bánh quy màu đỏ", "con cừu" (Talk aria, tests) |
| `sayPickup(lang, e)` / `sayTap(lang, e)` | "The red cookie!" / "Look, the red cookie!" (`name.say`, `tap`); `sayPlaced` = `sayRight` |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | missed Talk answer: "It is blue! Good try!", "It is an oval! Good try!", "It is the cat, meow! Good try!" / "Là con vịt đó, cạp cạp! Bé cố gắng lắm!", "It is the big one! Good try!" / "Là bánh quy to đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing}` (color / cookie with colour → colour; cookie with `big` / size → size; shape → shape; animal / sound → animal incl. its sound; number / dots → number; glyph → letter / number) — pass as `Voice.listen({choices:[{id, words}]})` |
| `drumPhrase(lang, thing, {art, color, size, bare})` (alias `piecePhrase`) | "the red cookie", "the big cookie", "the star cookie" (colour only with `color:true`), "the cookie with five chocolate chips", "the cow", "letter B", "small b", "number five" / "bánh quy màu đỏ", "bánh quy to", "bánh quy hình ngôi sao", "bánh quy có năm hạt sô-cô-la", "con bò", "chữ b thường", "số năm" (`drum:true` is accepted and ignored) |
| `phrase(lang, thing \| choice \| {nameKind, nameValue})` | the same for anything (ui.js aria labels) |
| `name(lang, kind, value)` | kinds `color, hue, shape, shapeH, size, drum (→ cookie), big, dots (→ chips), animal, sound, word, number, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers, sounds for animals) |
| `soundOf(lang, animal)` | "moo" / "ùm bò" |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "C is for", "starts with F", "Big B / small b"), + − =, " — " → ", ", "…" → ".", vi "chữ B" → "chữ bờ", vi "sô-cô-la" → "sô cô la"; "Pudi" unchanged |
| `initialOf(lang, animal)` | `{word, first}` ("ếch", "Ê") |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS (cow duck cat pig frog sheep hen mouse), SHAPES, COLORS, DRUM_KINDS (drum shape big dots animal glyph), NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

### 1.1 World event → line (DESIGN §0.9) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *prompts are protected* (the guard in `speakPrompt` lasts until the
prompt has actually been spoken: from its `onStart` **600 ms + 95 ms × chars**); *feedback (right / wrong) interrupts* unless
the prompt is still protected; *the wrong line is protected the same way*; *count words interrupt the previous count word*
(never queue counts); *round-done praise, hints and the party ask queue*; *skip a new praise if one started < 1.2 s ago*;
the peekaboo motion itself (`peekUp`, `peekDown`, `land`, `drumIn`), brushes, soft taps, cupcakes, the bell ring and the
party wave have **no line** (sound only — the friends' "boo!" / "hee-hee" are synthesized sounds, not speech); `peekTap`
and `leap` are **rare, short and only when Pudi is free**; speech is log-only for `speed > 1` (`Voice.setSpeed(n)`, also
read from `?speed=` by `Voice.init`). Pudi never talks over the child's turn more than needed: one line per event at most.

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` ("Good morning, bakery!" / "Noon! The oven is nice and warm!" / "Look, a pink sunset!" / "Starry night — last batch!") | interrupt (new chapter), weather queued |
| `round {round, surprise}` | `t('enter')` in the bubble ("Here come the peekaboo friends!" / "Các bạn ú òa tới rồi nè!"), not spoken — the prompt follows | — |
| `drumIn {id, i, x, y}` | — (the pot pops in) | no line |
| `peekUp {id, x, y, quick}` | — (a soft "pop" / "boo!" sound per friend; at enter and in the party wave many come at once) | **no line ever** |
| `peekDown {id, x, y}` | — (a soft "fwip" as it ducks) | **no line ever** |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first && step > 0})` — bubble + voice ("Peekaboo! Where’s the red cookie?", "Who says moo? Find the cow!", "Find the cookie with three chocolate chips!"); remember it for `pokePudi` / `idle`; Pudi `beat` pose (paws over eyes) 0.6 s | **protected prompt** (`priority: true`) |
| `peekTap {id, x, y}` (a tap on a hidden pot: the friend quick-peeks up; never judged) | `t('peekTap')` ("Knock knock!", "Who’s in there?", "Hello in there!", "Knock knock! Peekaboo!" / "Cốc cốc!", "Ai ở trong đó?", "Chào bạn trong hũ!", "Cốc cốc! Ú òa!") — **at most 1 in 4 peekTaps** (e.g. `if (++peekTaps % 4 === 1)`) **and only when Pudi is free** (`canInterrupt() && !speaking()`), never within 2.5 s of the last one; otherwise only the knock sound | never interrupts, never queued (drop it) |
| `ring {id, thing, note, judged, brush?}` | — (the tap sound; a brush softer) | no line ever |
| `count {id, i, n, x, y}` (chip cookie, right answer: the chips light one by one before the leap) | `sayCount(lang, i)` ("One!", "Two!" / "Một!", "Hai!") for **i < n**; for i === n say nothing — the `right` line that follows is the count run | **interrupt** the previous count word; no queue |
| `right {id, thing, x, y, count?}` | `sayRight(lang, e)` — "Peekaboo! The red cookie!", animals "Moo! The cow!", chips (with `e.count`) "One, two, three chips!" | interrupt (feedback), never over a protected prompt (then queue); then protected |
| `leap {id, x, y}` (take-off of the somersault, right after `right`) | optional `t('leap')` ("Whee!", "Boing!", "Up, up, up!", "What a flip!" / "Hú hà!", "Hây da!", "Nhảy nào!", "Lộn một vòng nè!") **only when nothing is speaking** — normally the `right` line is still playing, so this is skipped; the flour puff + "boing" sound do the work | never interrupts, never queued |
| `land {id, x, y, v}` | — (a soft thud into the pot, the pot wobbles) | no line |
| `lantern {i, x, y}` | — (the frosting "splat" + sprinkle twinkle; optional bubble `t('lantern')` "Yum! A cupcake gets frosting!") | no voice |
| `stepDone {step, last}` | — (the next `ask` follows `askGap` with the `next` wording; the right line is the praise) | |
| `wrong {id, got, want, streak, x, y}` | `sayWrong(lang, e + {thing})` ("Hee-hee! That’s the blue cookie. Where’s the red one?"); at most one wrong line per 1.5 s; after the 2nd miss the hint follows | interrupt unless protected (then queue); then **protected** for 600 + 95 ms × chars |
| `soft {x, y}` / brush of a done pot | — (a soft "tok") | no line |
| `hint {id}` | `t('hint')` ("Psst! Look at the shining one!" / "Nhìn nè! Bạn này đang lấp lánh.") | **queue** (the wrong line goes first) |
| `assist {}` | `t('hint')` ("Pudi will help! Tap this one!") | queue |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` (≤ 4 times, then stay quiet) | queue |
| `pokePudi` | repeat the current prompt (> 3 s after it was asked, not while Pudi is still saying it); with no prompt (party / out) `t('pudi.poke')` ("Woof woof! Hi there!" / "Gâu gâu! Chào bé nè!") | interrupt |
| `cymbalTap {x, y}` (the child taps the service bell) | `t('cymbal.tap')` ("Ding!" / "Reng reng!") — **rarely**: at most once per 8 s and only when nothing is speaking; otherwise just the bell sound | never over a prompt; no queue |
| `roundDone {round, stars, misses}` | ONE line: `t('great')` (0 misses, "Great finding, {child}!") or `t('praise')` | **queue** (never cut the right line); skip if a praise started < 1.2 s ago |
| `songAsk {}` (party starts) | `t('song')` ("Peekaboo party! Tap a pot!" / "Tiệc ú òa nào! Bé chạm vào hũ nhé!", ≤ 10 words) **once per session**, then `t('songShort')` ("Peekaboo party!" / "Tiệc ú òa!", ≤ 3 words) + bubble | queue after the praise, protected like a prompt; dropped when the child already started the wave |
| `songNote {id, i, note}` | — (the wave: every friend pops up "boo!", the cupcake above flashes; duck the music) | no line |
| `cymbal {x, y}` (Pudi rings the bell at the end of the wave) | — (the "ding!" sound; Pudi `cheer`) | no line |
| `songDone {auto}` | `t('songDone')` ("Ding! Peekaboo, everybody!" / "Reng! Ú òa cả nhà!") **only after the last party of a chapter** (before `levelDone`); otherwise no line — the wave + bell is the reward | queue |
| `drumsOut {}` | — (every friend ducks, the pots shrink away) | |
| `lamb` / `lambTap` | `t('surprise.lamb')` ("A little hedgehog came for crumbs!" / "Bạn nhím nhỏ đến ăn vụn bánh kìa!") via `sayWhenFree` / `t('lamb.tap')` ("Roll, roll! A spiky ball!") | free-line / interrupt (tap feedback), never over a protected prompt |
| `bird` / `birdTap {note}` | `t('surprise.bird')` ("A sparrow on the cupcake shelf!" / "Chim sẻ đậu trên kệ bánh kìa!") / `t('bird.tap')` (the sparrow sings the last note; line only if nothing is speaking) | same |
| `fireflies` / `fireflyTap {x, y}` | `t('surprise.fireflies')` ("Twinkle stars came in the window!" / "Sao nhỏ bay vào cửa sổ kìa!") / `t('firefly.tap')` (at most one tap line per 2 s) | same |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` ("Who says baa?", "How many chocolate chips?"); mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | queued after the praise; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question (n ≤ 3) | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` | queue |
| `sessionDone {stars, songs}` | `t('party')` ("Look at all our cupcakes!" / "Nhìn bánh kem của mình nè!"), then `t('session.done', {stars})` | interrupt, then queue |

Notes for main.js (lead):
- New handlers: `peekTap` (the 1-in-4 rule above; keep a counter + `lastPeekSay` time), `leap` (only `if (!speaking())`),
  `peekUp` / `peekDown` (sound only). `count` for chip cookies: `sayCount(i)` for i < n (no beat card any more).
- `sayBeatNudge` / `beatNudge` / `p.beat` / `right.beat` stay (reworded, harmless) because main.js still references
  `sayBeatNudge`; nothing generates beat steps.
- The `index.html` logo fallback text still reads "Ice Band" (ui.js overwrites it from `ui.logo1/2` at boot) — change the
  static text to "Pudi’s" / "Peekaboo Bakery" for the first paint.

### 1.2 Key list
- **ui.\***: `title, logo1, logo2, subtitle ("Find the peekaboo friends, frost the cupcakes!" / "Bé tìm các bạn ú òa, phết kem
  lên bánh nhé!"), tagline ("Play peekaboo in the bakery with Pudi the puppy!" / "Bé cùng cún Pudi chơi ú òa trong tiệm bánh
  nhé!"), play, playAgain, home, paused, resume, settings, holdForParents, age, years {n}, language, name, namePlaceholder,
  sound, music, volume, quieter, louder, voice ("Pudi’s voice" / "Giọng của Pudi"), mic, done, stars, chapter {n}, allDone
  {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay, listening ("Pudi is listening…"), tapPudi,
  tapHint ("Tap a friend when it peeks out"), swipeHint ("Tap a pot to say hello"), skip, gallery ("Our cupcakes"),
  langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colours" / "Màu sắc", shapes "Shapes" / "Hình dạng", size "Big and Small" / "To và
  nhỏ", count "Count the Chips" / "Đếm hạt sô-cô-la", animals "Animal Friends" / "Bạn động vật", letters "Letter Cookies" /
  "Bánh quy chữ cái", lower, initial, add, sub, oddeven (unchanged).
- **weather.0..3** (morning, noon, sunset, night — one string each, see §0).
- **Prompts** (3 wordings; required params → else the fallback) — what content.js sends: `p.colors {color}`, `p.shapes
  {shape}` (a `{color}` param is ignored), `p.shapes5 {shape, color}` (→ `p.shapes`), `p.size {size}` or `{big}` (→
  `p.sizeAny`), `p.animals {animal}` (+ derived `{sound}`), `p.count {n, kind 'dots'}`, `p.letters {letter}`, `p.lower
  {letter, small}`, `p.initial {letter, animal}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`; legacy `p.beat {n}`
  (`{timesHead}`, `{times}`; vi "lần"); `p.any`; `p.next` ("Next one!", "One more!", "Now," / "Tiếp nào!", "Thêm nữa nhé!",
  "Giờ thì").
- **Lines**: `name.say {thing}`, `tap {thing}`, `right {thing}` (+ a `{child}` variant), `right.label {label}`,
  `right.animal {sound, thing}`, `right.beat {num, times}` (legacy), `right.parity {num, parity}`, `right.initial {letter,
  word}`, `right.sum {expr, ans}`, `right.any`, `countDone {num, items}`, `beatNudge {done, left}` (legacy), `lantern`,
  **`peekTap`** (4 wordings, ≤ 4 words), **`leap`** (4 wordings, ≤ 4 words), `wrong.thing {got, want}`, `wrong.animal {got,
  gotSound, want, sound}`, `wrong.count {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`, `wrong.initial
  {word, first}`, `wrong.any`, `stepDone`, `song` (party ask, ≤ 10 words), `songShort` (≤ 3 words), `songDone {child}`,
  `cymbal.tap`, `enter`, `surprise.lamb`, `lamb.tap`, `surprise.bird`, `bird.tap`, `surprise.fireflies`, `firefly.tap`,
  `pudi.poke`, `hint`, `idle {child}`, `praise`, `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors` "What colour is this
  cookie?" / "Bánh quy này màu gì nhỉ?" (never says the colour), `talk.colorsWhich {color}`, `talk.shapes {shape}` "Which one
  is the star?" / "Hình ngôi sao là cái nào nhỉ?", `talk.shapes5`, `talk.size {size}` "Which cookie is big?", `talk.count`
  "How many chocolate chips?" / "Có mấy hạt sô-cô-la nào?" (never says n), `talk.animals {animal}` → **"Who says baa?" / "Ai
  kêu be be nhỉ?"** (→ "Who is this?" / "Đây là con gì nhỉ?"), `talk.animalsWho`, `talk.letters`, `talk.lower`,
  `talk.initial {animal}`, `talk.add / sub {a, b}` (→ `talk.calc`), `talk.oddeven {parity}`; `talk.wrong(.a, .animal
  {answer, sound}, .size, .letter, .small, .number, .any)`.
- No key was removed.

### 1.3 Names
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape (shapeH) | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục (shapeH — used in every cookie phrase and prompt: hình ngôi sao, hình trái tim) |
| drum (a cookie buddy) | red cookie, big cookie | bánh quy màu đỏ, bánh quy to |
| big (legacy) | big cookie | bánh quy to |
| dots | one chocolate chip, five chocolate chips | năm hạt sô-cô-la (phrase "bánh quy có năm hạt sô-cô-la") |
| animal | cow, duck, cat, pig, frog, sheep, hen, mouse | con bò, con vịt, con mèo, con heo, con ếch, con cừu, con gà mái, con chuột |
| sound | moo, quack, meow, oink, ribbit, baa, cluck, squeak | ùm bò, cạp cạp, meo meo, ụt ịt, ộp ộp, be be, cục tác, chít chít |
| word (initial) | as animal (C, D, C, P, F, S, H, M) | bò B, vịt V, mèo M, heo H, ếch Ê, cừu C, gà mái G, chuột C |
| size | big, small | to, nhỏ |
| number 0–20, letter, sum, diff, parity | words; letters as written; "two plus three"; odd / even | words; kindergarten phonics (b → bờ, c → cờ, k → ca, q → quờ, y → i dài …); "hai cộng ba"; lẻ / chẵn |

Spoken extras (`words`): EN "a cow", "moo moo", "ducky", "quack quack", "kitty", "kitten", "meow meow", "piggy", "piglet",
"oink oink", "froggy", "croak", "baa baa", "chicken", "chick", "cluck cluck", "mice", "squeak squeak", "eek" … / VI "bò",
"bò sữa", "ụm bò", "vịt", "quạc quạc", "mèo", "meo", "heo", **"lợn"**, "con lợn", "ủn ỉn", "ếch", "con nhái", "ộp", "cừu",
"be be be", **"gà"**, "con gà", "gà mái", "cục ta cục tác", "chuột", "chuột nhắt", "chút chít", "chít" — every form also
without diacritics ("bo", "vit", "ga mai", "chuot", "cap cap", "op op"). Size: "bánh to", "bánh quy to", "bánh quy nhỏ".
Ambiguous single words match nothing: "con", "bạn", "xanh". "là con gà mái đó", "bánh quy màu đỏ", "bánh quy hình ngôi
sao", "the red cookie", "the big cookie" all match. No spoken form is shared by two values of one kind (tested).
`animalOf` also accepts "chicken" → hen, "kitty" / "kitten" → cat, "piggy" / "piglet" → pig; an unknown animal is named as
written (underscores → spaces) and never throws.

## 2. Voice (`PB.Voice`) — the proven engine
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**, `say` resolves `{spoken:false, reason:'speed'}`; `init` reads `?speed=`),
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `PB.debug.voiceLog`, also when muted or at test speed), `spoken(lang, text)`, `RATE` 0.9 /
`PITCH` 1.2, `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null,
transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox, Bells …) −60. Lists are
  read at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Pudi: **rate 0.9, pitch 1.2** (a small cheerful puppy baker; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese
  tones).
- Count words are tiny utterances ("One!"); with `interrupt` the engine cancels and speaks after 50–90 ms, so a chip lit every
  0.5 s still gets its number (the previous one is cut, never queued).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting). TTS loudness itself is the
  phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s, Chrome cuts utterances at
  ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.
- Music ducking: duck the music bed on `onStart`, restore on `onEnd`; the party wave's own pops and the bell are not ducked.

## 3. iOS / Safari findings (re-checked 4 Dec 2026)
- **2026 check**: a web search for iOS 26 / Safari 26–27 Web Speech changes turned up the Safari 27 release notes and the
  same iOS 26 voice-selection regression thread as before, plus native-only reports (SFSpeechRecognizer on iOS 26.4/26.5
  simulators, phonetic pronunciation in the iOS 27 beta). Nothing changes `speechSynthesis` / `webkitSpeechRecognition` for a
  web page in a way that needs a code change, so the engine stays as it is. Re-test on a real device when iOS 27 ships widely.
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet). All game sounds (pops, giggles, the bell) are synthesized Web Audio, so this matters most here.
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale").
- **Vietnamese voice "Linh"**: built into iOS/iPadOS (vi-VN), so `getVoices()` lists it even when nothing was downloaded;
  `voice.js` sets `utterance.voice` by name. Better one: **Settings › Accessibility › Spoken Content › Voices › Vietnamese**
  (Linh Enhanced if offered). iOS 26 regression: the voice chosen in Spoken Content is ignored by web speech and downloaded
  Enhanced voices are often missing from `getVoices()` — so we never rely on the default voice. `hasVoice('vi') === false`
  (no vi voice at all, e.g. some Android / desktop browsers) → show `ui.voiceMissing`. Linh reads the onomatopoeia ("ùm bò",
  "cạp cạp", "ụt ịt", "ộp ộp", "cục tác", "chít chít", "Ú òa", "Cốc cốc", "Reng reng") as ordinary syllables — fine; "sô-cô-la"
  is sent as "sô cô la" so no voice spells the hyphens. EN voices read "moo", "quack", "oink", "ribbit", "baa", "squeak",
  "Peekaboo", "Hee-hee", "Whee" naturally. Keep sound words short: Samantha stretches long letter runs ("mooooo") into
  odd vowels or spelled letters on some iOS versions.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled (it
  usually needs a network) and is **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed`
  turns it off for the session. Vietnamese recognition (`vi-VN`) works but often returns words without diacritics or with the
  wrong tone ("ga mai", "con vit", "cap cap") — the matcher compares stripped forms too, and keeps every animal's
  stripped forms unique (tested). Apple's on-device SpeechAnalyzer (iOS 26) is
  native-only. The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- Reported WebKit hang: `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a
  fresh recognizer per `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).
Sources: MDN `AudioSession.type`; W3C Audio Session WD; Apple Developer Forums thread 804648 ("AVSpeechSynthesisVoice ignores
user-selected voices in iOS 26"), 840302 (SFSpeechRecognizer on iOS 26.4/26.5 simulators), 835921 (phonetic pronunciations
in iOS 27 beta 1); Safari 27 release notes (developer.apple.com/documentation/safari-release-notes); Apple support "Hear
iPhone speak the screen" (Spoken Content).

## 4. Input (`PB.Input`) — one-finger TAP
```js
const detach = PB.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y), // press on a pot / friend → judged at once (or it peeks up)
  move:   (x, y, ev) => world.pointerMove(x, y), // EVERY move of that finger, in order (a slide may start the party)
  up:     (x, y, ev) => world.pointerUp(x, y),   // end of the gesture
  cancel: ()         => world.cancelDrag(),      // pointercancel, blur, hidden, rotation → the gesture ends, no more taps
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event. Never a point object** (the Dino Nest Sort pitfall: `p => world.pointerDown(p.x, p.y)` taps nothing). It is
documented in a box at the top of `input.js` and tested. Non-finite points are dropped; an `up` without a mappable point
becomes `cancel()`.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**) — the tap lands with no delay, which matters for peekaboo (a friend is up only a few seconds; a fast
  second tap is a new `pointerdown`; there is no double-tap zoom: `kidProof`). Every `pointermove` of that finger reaches
  `move` synchronously and unthrottled (tested: a 60-move slide arrives complete and in order, the release point far outside
  the canvas still reaches `up`), `up` arrives exactly once — also when lifted over the HUD / bubble (capture + window
  fallback, no double delivery). iOS sends one move per frame, so a fast slide jumps 40–80 px between moves: the world tests
  the **segment** from the previous point against each pot's hit area, not just the point.
- **Extra fingers are ignored** (a resting second hand never taps a second friend or restarts the gesture). Recovery when the active finger is known to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a
  mouse press replacing a touch, the touch-fallback's active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS`
  (6 s; only checked when another finger presses) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.
- Functional QA must drive **real CDP touch events** (a tap on an up friend, a tap on a hidden pot → peek-up, a tap on the
  bell, a tap that starts the party) — the bot calls `world.pointerDown/Move/Up` directly and proves nothing about fingers.

## 5. Adding a language / a thing
- New animal: `ANIMALS`, `NAMES.*.animal|word|sound`, `WORDS.*.animal`, `WORD_LIST`, run the test.
- New peeker kind: `DRUM_KINDS`, `drumPhrase`, `kvRaw`, `thingFromName`, `sayRight` / `sayWrong` branches, the test sweep.
- New language: `LANGS`, `NAMES[xx]` (all kinds incl. sounds), `ITEMS`, `RUN`, `timesWord`, `NUM`, `NUM_ALT`, letters,
  `WORDS[xx]`, `WORD_LIST[xx]`, a complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`,
  `drumPhrase` word order; `voice.js`: `LANG_TAG`, `PREFERRED`.
